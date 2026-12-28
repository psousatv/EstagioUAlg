<?php
declare(strict_types=1);

/**
 * Motor de controlo documental v2.0 — sem efeitos de escrita.
 * A matriz fornece regras, não código executável.
 * Os factos confirmados são exclusivamente de origem servidor.
 */
final class ControloDocumental
{
    private const VERSAO = '2.0';
    private const NATUREZA_DESCONTINUADO = 9;
    private const ORDEM = [200=>10, 201=>20, 202=>30, 203=>40, 205=>50,
        206=>60, 208=>70, 215=>80, 219=>90, 220=>100];

    private static function vazio($v): bool
    {
        return $v === null || (is_string($v) && trim($v) === '');
    }

    private static function texto($v): ?string
    {
        return self::vazio($v) ? null : trim((string)$v);
    }

    private static function data($v): ?string
    {
        if (!is_string($v) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $v, $m)) {
            return null;
        }
        return checkdate((int)$m[2], (int)$m[3], (int)$m[1]) ? $v : null;
    }

    // Evita comparações monetárias DOUBLE: só aceita decimal exato de origem confirmada.
    private static function centimos($v): ?int
    {
        if (!is_int($v) && !is_string($v)) return null;
        if (!preg_match('/^(\d{1,13})(?:\.(\d{1,2}))?$/D', (string)$v, $m)) return null;
        return (int)$m[1] * 100 + (int)str_pad($m[2] ?? '', 2, '0');
    }

    private static function tri(array $valores): ?bool
    {
        if (in_array(false, $valores, true)) return false;
        return in_array(null, $valores, true) ? null : true;
    }

    private static function seletor($regra, $facto): ?bool
    {
        if (self::vazio($regra)) return true;
        if (self::vazio($facto)) return null;
        return self::texto($regra) === self::texto($facto);
    }

    // Classificação pelo catálogo procedimento, nunca pelo valor duplicado de processo.
    private static function correspondencia(array $r, array $p): ?bool
    {
        return self::tri([
            self::seletor($r['cdr_proced_cod'] ?? null, $p['proced_cod_real'] ?? null),
            self::seletor($r['cdr_contrato'] ?? null, $p['proced_contrato'] ?? null),
            self::seletor($r['cdr_regime'] ?? null, $p['proced_regime'] ?? null),
            self::seletor($r['cdr_proced_escolha'] ?? null, $p['proced_escolha'] ?? null),
        ]);
    }

    // Quando não há catálogo, não apresentar todas as regras de outros procedimentos.
    private static function candidata(array $r, array $p): bool
    {
        $codigo = $r['cdr_proced_cod'] ?? null;
        if (!self::vazio($codigo) && self::texto($codigo) !== self::texto($p['proces_proced_cod'] ?? null)) {
            return false;
        }
        // Se a própria linha do procedimento divergir da matriz, conservar a proposta
        // apenas para revisão; o resultado nunca será automaticamente decisivo.
        if (!self::vazio($codigo)) return true;
        return self::correspondencia($r, $p) !== false;
    }

    private static function criterio(array $r, array $p, array $factos): array
    {
        $testes = [];
        $testes['classificacao'] = self::correspondencia($r, $p);
        $min = $r['cdr_valor_min'] ?? null;
        $max = $r['cdr_valor_max'] ?? null;

        if (!self::vazio($min) || !self::vazio($max)) {
            $preco = self::centimos($factos['preco_contratual_confirmado'] ?? null);
            $a = self::vazio($min) ? null : self::centimos($min);
            $b = self::vazio($max) ? null : self::centimos($max);
            $testes['preco contratual'] = ($preco === null ||
                (!self::vazio($min) && $a === null) ||
                (!self::vazio($max) && $b === null)) ? null :
                (($a === null || $preco >= $a) && ($b === null || $preco <= $b));
        }

        $de = $r['cdr_vigencia_de'] ?? null;
        $ate = $r['cdr_vigencia_ate'] ?? null;
        if (!self::vazio($de) || !self::vazio($ate)) {
            // Data de referência jurídica validada — não utilizar data de registo,
            // adjudicação ou relógio do servidor como substituto.
            $data = self::data($factos['data_regime_confirmada'] ?? null);
            $a = self::data($de);
            $b = self::data($ate);
            $testes['vigencia legal'] = ($data === null ||
                (!self::vazio($de) && $a === null) ||
                (!self::vazio($ate) && $b === null)) ? null :
                (($a === null || $data >= $a) && ($b === null || $data <= $b));
        }

        $condicao = self::texto($r['cdr_condicao'] ?? null);
        // Chaves declarativas: jamais eval(), SQL ou expressão em JavaScript.
        // Confirmar por chave da regra evita reutilizar a dispensa de um documento
        // num documento diferente sem intenção do responsável.
        $confirmacao = $factos['condicoes'][$r['cdr_chave'] ?? ''] ?? null;
        $testes['condicao'] = $condicao === null ? true :
            (is_bool($confirmacao) ? $confirmacao : null);

        return ['valor'=>self::tri(array_values($testes)), 'testes'=>$testes];
    }

    private static function marco(array $r, array $p, array $factos): ?bool
    {
        $testes = [];
        $momento = self::texto($r['cdr_momento'] ?? null);
        if ($momento !== null) {
            $v = $factos['marcos'][$momento] ?? null;
            $testes[] = is_bool($v) ? $v : null;
        }

        if (!self::vazio($r['cdr_estado_exigivel'] ?? null)) {
            $actual = self::ORDEM[(int)($p['proces_estado'] ?? -1)] ?? null;
            $alvo = self::ORDEM[(int)$r['cdr_estado_exigivel']] ?? null;
            // Usar estado como marco apenas se a regra o especificar e se o processo
            // tiver sequência confirmada. 214 e estados finais especiais não são ordinais.
            $testes[] = ($actual !== null && $alvo !== null &&
                ($factos['hierarquia_confirmada'] ?? null) === true)
                ? $actual >= $alvo : null;
        }

        return $testes === [] ? null : self::tri($testes);
    }

    private static function resolver(array $ativas, array $p, array $factos): array
    {
        $possiveis = [];
        foreach ($ativas as $r) {
            $criterio = self::criterio($r, $p, $factos);
            if ($criterio['valor'] !== false) {
                $possiveis[] = ['regra'=>$r, 'criterio'=>$criterio];
            }
        }
        if ($possiveis === []) {
            return ['estado'=>'avaliar', 'motivo'=>'Não existe regra ativa aplicável confirmada.', 'regra'=>null];
        }
        $prioridade = max(array_map(static fn($v)=>(int)$v['regra']['cdr_prioridade'], $possiveis));
        $topo = array_values(array_filter($possiveis, static fn($v)=>(int)$v['regra']['cdr_prioridade'] === $prioridade));
        foreach ($topo as $v) {
            if ($v['criterio']['valor'] !== true) {
                return ['estado'=>'avaliar','motivo'=>'Condição, preço, vigência ou classificação da regra prioritária por confirmar.', 'regra'=>null];
            }
        }

        // Só consolidar regras de mesma prioridade quando a decisão e o marco coincidem.
        $assinaturas = array_unique(array_map(static fn($v)=>json_encode([
            (int)($v['regra']['cdr_resultado'] ?? -1), $v['regra']['cdr_momento'] ?? null,
            $v['regra']['cdr_estado_exigivel'] ?? null, $v['regra']['cdr_documento'] ?? null,
            $v['regra']['cdr_origem'] ?? null
        ]), $topo));
        if (count($assinaturas) !== 1) {
            return ['estado'=>'avaliar','motivo'=>'Conflito entre regras ativas da mesma prioridade.', 'regra'=>null];
        }
        $r = $topo[0]['regra'];
        $resultado = (int)($r['cdr_resultado'] ?? -1);
        if ($resultado === 0) {
            return ['estado'=>'na','motivo'=>'Dispensa confirmada pela regra ativa.', 'regra'=>$r];
        }
        if ($resultado !== 1) {
            return ['estado'=>'avaliar','motivo'=>'Regra condicional: exige avaliação complementar.', 'regra'=>$r];
        }
        $marco = self::marco($r, $p, $factos);
        if ($marco === false) {
            return ['estado'=>'futuro','motivo'=>'Obrigação confirmada; marco ainda não atingido.', 'regra'=>$r];
        }
        if ($marco === null) {
            return ['estado'=>'avaliar','motivo'=>'Obrigação possível; momento de exigibilidade não confirmado.', 'regra'=>$r];
        }

        // NULL: formato de evidência por definir na matriz. Não gerar falhas.
        if (self::vazio($r['cdr_documento'] ?? null)) {
            return ['estado'=>'avaliar','motivo'=>'Marco atingido, mas a forma de evidência ainda não foi definida.', 'regra'=>$r];
        }
        return ['estado'=>'exigivel','motivo'=>'Regra ativa, condição e marco confirmados.', 'regra'=>$r];
    }

    private static function regraPublica(array $r, array $p, array $factos): array
    {
        $criterio = self::criterio($r, $p, $factos);
        return [
            'chave'=>(string)$r['cdr_chave'], 'origem'=>$r['cdr_origem'] ?? null,
            'ativa'=>(int)$r['cdr_ativo'] === 1,
            'resultado'=>(int)$r['cdr_resultado'], 'prioridade'=>(int)$r['cdr_prioridade'],
            'condicao'=>$r['cdr_condicao'] ?? null, 'momento'=>$r['cdr_momento'] ?? null,
            'fundamento'=>$r['cdr_fundamento'] ?? null, 'nota'=>$r['cdr_nota'] ?? null,
            'valor_min'=>$r['cdr_valor_min'] ?? null, 'valor_max'=>$r['cdr_valor_max'] ?? null,
            'vigencia_de'=>$r['cdr_vigencia_de'] ?? null, 'vigencia_ate'=>$r['cdr_vigencia_ate'] ?? null,
            'testes'=>$criterio['testes'],
        ];
    }

    /** Função pura: também utilizada pelos testes. Não lê HTTP nem escreve na BD. */
    public static function avaliar(array $p, array $catalogo, array $movimentos,
        array $regras, array $documentosPorChave, bool $documentosOK,
        array $excecoes = [], array $factos = [], bool $excecoesOK = true): array
    {
        $avisos = [];
        $codigo = $p['proced_cod_real'] ?? null;
        $divergencia = self::vazio($codigo) ||
            self::texto($p['proces_contrato'] ?? null) !== self::texto($p['proced_contrato'] ?? null);
        $especial = in_array((int)($p['proces_estado'] ?? -1), [207,210,221,224,225,299,999], true);
        $indefinido = in_array((int)$codigo, [0,999], true);
        $historico = self::texto($p['proced_estado'] ?? null) !== 'Activo';
        $bloqueado = $divergencia || $especial || $indefinido || $historico;
        if ($divergencia) $avisos[] = 'Classificação divergente ou procedimento inexistente; avaliação automática suspensa neste processo.';
        if ($especial) $avisos[] = 'Estado final/protegido: não gerar novas falhas.';
        if ($indefinido) $avisos[] = 'Procedimento por definir.';
        if ($historico) $avisos[] = 'Procedimento histórico ou estado do catálogo por confirmar.';
        if (!$documentosOK) $avisos[] = 'Não foi possível verificar as associações documentais; a ausência de documento não será considerada falha.';
        if (!$excecoesOK) $avisos[] = 'Não foi possível consultar exceções; avaliação automática suspensa.';

        $porDescr = [];
        $ativadas = 0;
        $legadasAtivas = 0;
        foreach ($regras as $r) {
            if (($r['cdr_versao'] ?? null) !== self::VERSAO) {
                if ((int)($r['cdr_ativo'] ?? 0) === 1) $legadasAtivas++;
                continue;
            }
            if (!self::candidata($r, $p)) continue;
            $porDescr[(int)$r['cdr_descr_cod']][] = $r;
            if ((int)$r['cdr_ativo'] === 1) $ativadas++;
        }
        if ($legadasAtivas) $avisos[] = 'Existem regras legadas ativas; o motor v2 não as interpreta. Rever política de migração.';
        $porMov = [];
        foreach ($movimentos as $m) $porMov[(int)$m['historico_descr_cod']][] = $m;
        $porExc = [];
        foreach ($excecoes as $e) {
            if ((int)($e['cde_ativo'] ?? 0) === 1) $porExc[(int)$e['cde_descr_cod']][] = $e;
        }

        $financiamento = (int)$codigo === 800 || (int)($p['proces_estado'] ?? 0) === 214 ||
            (float)($p['proces_cand_fundo'] ?? 0) > 0 || (float)($p['proces_cand_recebido'] ?? 0) > 0 ||
            isset($porMov[90]) || isset($porMov[91]) || isset($porMov[92]);
        foreach (['proces_cand','proces_cand_cnt'] as $campo) {
            $v = strtolower(trim((string)($p[$campo] ?? '')));
            if (!in_array($v, ['', 'n.a.', 'n.a', 'na', 'n.d.', 'nd', '0', '-'], true)) $financiamento = true;
        }

        $itens = [];
        foreach ($catalogo as $d) {
            $cod = (int)$d['descr_cod'];
            $natureza = (int)($d['descr_ctrl_natureza'] ?? 0);
            if ($natureza <= 0 || self::vazio($d['descr_ctrl_fase'] ?? null)) continue;
            $rs = $porDescr[$cod] ?? [];
            $ms = $porMov[$cod] ?? [];
            $es = $porExc[$cod] ?? [];

            // Matriz por procedimento + ocorrências reais. Nenhuma regra/ocorrência
            // significa fora da listagem contextual, não uma dispensa legal.
            if (!$rs && !$ms && !$es) continue;
            usort($rs, static fn($a,$b)=>
                (int)$b['cdr_ativo'] <=> (int)$a['cdr_ativo'] ?:
                (int)$b['cdr_prioridade'] <=> (int)$a['cdr_prioridade'] ?:
                strcmp((string)$a['cdr_chave'], (string)$b['cdr_chave']));

            $ativas = array_values(array_filter($rs, static fn($r)=>(int)$r['cdr_ativo']===1));
            // Financiamento transversal: propostas inativas só entram quando há
            // indícios, candidatura ou ocorrência. Isto não declara uma dispensa.
            if (in_array($cod,[90,91,92],true) && !$financiamento && !$ms && !$es && !$ativas) continue;
            $pendencias = [];
            $quantidade = 0;
            $registos = [];
            foreach ($ms as $m) {
                $key = (string)($m['historico_key'] ?? '');
                if ($key !== '') {
                    $registos[] = $key;
                    $quantidade += (int)($documentosPorChave[$key] ?? 0);
                }
                if ((int)($m['historico_pendente'] ?? 0) === 1 &&
                    (int)($m['historico_pendente_resolvido'] ?? 0) !== 1) $pendencias[] = $key;
            }

            $decisao = ['estado'=>'avaliar','motivo'=>'Propostas inativas; exigibilidade por validar.', 'regra'=>null];
            if (!$bloqueado && $excecoesOK && !$legadasAtivas && !$es && $ativas) {
                $decisao = self::resolver($ativas, $p, $factos);
            } elseif ($es) {
                // A tabela v1 não certifica aprovação jurídica de exceções. Não
                // permitir que uma exceção apague obrigação legal ou gere uma falta.
                $decisao['motivo'] = 'Exceção ativa registada; confirmar fundamento e aprovação.';
            } elseif ($bloqueado) {
                $decisao['motivo'] = 'Classificação ou situação especial requer avaliação manual.';
            } elseif (!$rs) {
                $decisao['motivo'] = 'Ocorrência histórica sem proposta correspondente na matriz v2.';
            } elseif (!$excecoesOK || $legadasAtivas) {
                $decisao['motivo'] = 'Condições de segurança da avaliação não confirmadas.';
            }

            // Natureza 9 é uma classificação atual, não uma data de revogação.
            // Uma obrigação histórica só é automática se a regra ativa selecionada
            // tiver termo de vigência confirmado e data jurídica confirmada dentro
            // do intervalo. Nunca inferir a data a partir do registo do processo.
            $descontinuado = $natureza === self::NATUREZA_DESCONTINUADO;
            if ($descontinuado) {
                if (in_array($decisao['estado'], ['exigivel','futuro'], true)) {
                    $regra = $decisao['regra'];
                    $ate = self::data($regra['cdr_vigencia_ate'] ?? null);
                    $dataJuridica = self::data($factos['data_regime_confirmada'] ?? null);
                    if ($ate === null || $dataJuridica === null || $dataJuridica > $ate) {
                        $decisao = ['estado'=>'avaliar',
                            'motivo'=>'Descritivo descontinuado: confirmar vigência histórica antes de exigir.',
                            'regra'=>null];
                    }
                } elseif ($decisao['estado'] === 'avaliar' && !$ativas && !$es &&
                          $excecoesOK && !$legadasAtivas) {
                    $decisao['motivo'] = 'Descritivo descontinuado: sem regra ativa ou exceção; eventual obrigação histórica por validar.';
                }
            }

            $estado = $decisao['estado'];
            $motivo = $decisao['motivo'];
            // A evidência associada é independente da exigibilidade. Pendência
            // explícita não fica escondida por um documento existente (v03).
            if ($pendencias) {
                $estado='pendente'; $motivo='Existe pendência ativa no histórico.';
            } elseif ($documentosOK && $quantidade > 0) {
                $estado='concluido'; $motivo='Documento ativo associado ao histórico.';
            } elseif ($estado === 'exigivel') {
                $tipo = (int)($decisao['regra']['cdr_documento'] ?? -1);
                if ($tipo === 1 && $documentosOK) {
                    $estado='falta'; $motivo='Documento exigível e marco confirmado; sem associação ativa.';
                } elseif ($tipo === 0 && ($factos['evidencias'][$cod] ?? null) === true) {
                    $estado='concluido'; $motivo='Evidência equivalente confirmada.';
                } else {
                    $estado='avaliar'; $motivo='Evidência documental/equivalente por verificar.';
                }
            } elseif ($estado === 'avaliar' && $descontinuado && !$ativas && !$es &&
                      $excecoesOK && !$legadasAtivas) {
                $estado='informativo';
                // Sem efeito sobre a exigibilidade: continua por avaliar.
                $motivo='Descritivo descontinuado; consulta histórica. Não constitui dispensa legal.';
            } elseif ($estado === 'avaliar' && $natureza === 4 && !$ativas && !$es) {
                $estado='informativo'; $motivo='Registo informativo; não constitui falha documental.';
            } elseif ($estado === 'avaliar' && $ms && $documentosOK && !$quantidade) {
                $motivo .= ' Existe movimento sem documento ativo associado.';
            }

            if ($descontinuado && $estado !== 'informativo' &&
                strpos($motivo, 'Descritivo descontinuado') === false) {
                $motivo .= ' Descritivo descontinuado.';
            }
            $itens[] = [
                'cod'=>$cod, 'descr_nome'=>$d['descr_nome'], 'descr_ctrl_fase'=>$d['descr_ctrl_fase'],
                'descr_ctrl_ordem'=>(int)($d['descr_ctrl_ordem'] ?? 0),
                'estado'=>$estado, 'motivo'=>$motivo, 'exigibilidade'=>$decisao['estado'],
                'documentos'=>$documentosOK ? $quantidade : null, 'registos'=>$registos,
                'pendencias'=>$pendencias, 'regra_aplicada'=>$decisao['regra']['cdr_chave'] ?? null,
                'regras'=>array_map(static fn($r)=>self::regraPublica($r,$p,$factos), $rs),
                'excecoes'=>array_map(static fn($e)=>[
                    'motivo'=>$e['cde_motivo'] ?? '', 'resultado'=>(int)($e['cde_resultado'] ?? 2)
                ], $es)
            ];
        }
        usort($itens, static fn($a,$b)=>strcmp($a['descr_ctrl_fase'],$b['descr_ctrl_fase']) ?:
            $a['descr_ctrl_ordem'] <=> $b['descr_ctrl_ordem'] ?: $a['cod'] <=> $b['cod']);

        $kpis = array_fill_keys(['concluido','falta','futuro','pendente','na','avaliar','informativo'],0);
        foreach ($itens as $i) $kpis[$i['estado']]++;
        return ['disponivel'=>true, 'versao'=>self::VERSAO, 'regras_ativas'=>$ativadas,
            'modo'=>$ativadas ? 'avaliacao' : 'consulta',
            'documentos_verificados'=>$documentosOK, 'avisos'=>$avisos, 'itens'=>$itens, 'kpis'=>$kpis];
    }

    /** Adaptador MySQL. Usa os três campos já confirmados de processo_documentos. */
    public static function consultar(PDO $mysqlConn, array $p, array $catalogo, array $movimentos): array
    {
        $id = (int)$p['proces_check'];
        $stmt = $mysqlConn->prepare("SELECT * FROM controlo_documental_regras
            WHERE (cdr_versao = '2.0' AND (cdr_proced_cod IS NULL OR cdr_proced_cod = ?))
               OR (cdr_ativo = 1 AND (cdr_versao IS NULL OR cdr_versao <> '2.0'))");
        $stmt->execute([(int)($p['proces_proced_cod'] ?? 0)]);
        $regras = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $docs = []; $docsOK = true;
        try {
            $stmt = $mysqlConn->prepare('SELECT d.doc_historico_key AS historico_key, COUNT(*) AS total
                FROM processo_documentos d
                INNER JOIN historico h ON h.historico_key = d.doc_historico_key
                WHERE h.historico_proces_check = ? AND d.doc_processo = ? AND d.doc_ativo <> 0
                GROUP BY d.doc_historico_key');
            $stmt->execute([$id, (string)$id]);
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $d) {
                $docs[(string)$d['historico_key']] = (int)$d['total'];
            }
        } catch (Throwable $e) {
            $docsOK = false;
            error_log('[Controlo documental/documentos] '.$e->getMessage());
        }

        $excecoes = []; $excecoesOK = true;
        try {
            $stmt = $mysqlConn->prepare('SELECT cde_descr_cod,cde_resultado,cde_motivo,cde_historico_key,cde_ativo
                FROM controlo_documental_excecoes WHERE cde_proces_check=? AND cde_ativo=1');
            $stmt->execute([$id]);
            $excecoes = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Throwable $e) {
            $excecoesOK = false;
            error_log('[Controlo documental/excecoes] '.$e->getMessage());
        }

        // Ainda não existem campos validados para confirmar estes factos jurídicos.
        // Não importar valores de GET, JS, proces_val_base ou totais de adjudicações.
        $factos = [];
        return self::avaliar($p,$catalogo,$movimentos,$regras,$docs,$docsOK,$excecoes,$factos,$excecoesOK);
    }
}
