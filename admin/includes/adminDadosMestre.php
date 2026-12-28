<?php
declare(strict_types=1);

if (!defined('COMPRAS_ADMIN_ENTRY') || !function_exists('adminCabecalho')) {
    http_response_code(404);
    exit;
}

// Identificadores SQL apenas desta configuração interna. Não derivar de GET/POST.
function mdConfig(string $module): array {
    if ($module === 'procedimentos') {
        return [
            'table'=>'procedimento','key'=>'proced_cod','name'=>'proced_nome',
            'title'=>'Gestão do Tipo de Procedimentos','label'=>'Procedimento',
            'index'=>'procedimentosIndex.php','crud'=>'crudProcedimento.php',
            'fields'=>[
                'Identificação'=>[
                    'proced_nome'=>['Designação','text',100],
                    'proced_sigla'=>['Sigla','text',50],
                    'proced_estado'=>['Estado','text',50],
                ],
                'Classificação'=>[
                    'proced_regime'=>['Regime','text',50],
                    'proced_contrato'=>['Tipo de contrato','text',50],
                    'proced_escolha'=>['Modalidade','text',50],
                ],
                'Condições contratuais'=>[
                    'proced_cpv_tipo'=>['Tipo CPV','int',2147483647,-2147483648],
                    'proced_cpv_sigla'=>['Sigla CPV','text',50],
                    'proced_garantia'=>['Garantia (dias)','int',2147483647,0,'0'],
                    'proced_limite'=>['Limite (€)','decimal',10,0,'0.00'],
                ],
                'Enquadramento legal'=>[
                    'proced_dl_legal_simples'=>['Diploma (referência breve)','text',100],
                    'proced_dl_legal'=>['Diploma legal','text',100],
                    'proced_art_legal'=>['Artigo / fundamento','text',100],
                ],
                'Organização interna'=>[
                    'proced_interno'=>['Regra interna','text',100],
                    'proced_interno_obs'=>['Observações internas','text',250],
                    'proced_achiever'=>['Achiever','text',250],
                ],
            ],
            'selects'=>['proced_estado','proced_regime','proced_contrato','proced_escolha','proced_cpv_tipo','proced_cpv_sigla'],
            'search'=>['proced_nome','proced_sigla','proced_escolha'],
            'filters'=>['proced_regime'=>'Regime','proced_contrato'=>'Contrato','proced_estado'=>'Estado'],
            'columns'=>['proced_regime'=>'Regime','proced_contrato'=>'Contrato','proced_escolha'=>'Modalidade','proced_estado'=>'Estado'],
            'refs'=>[
                'Processos'=>['processo','proces_proced_cod'],
                'Aplicabilidade do encerramento'=>['encerramento_aplicabilidade','enca_proced_cod'],
                'Regras da matriz'=>['controlo_documental_regras','cdr_proced_cod'],
                'Backup das regras'=>['mcd_v2_backup_regras','cdr_proced_cod'],
            ],
            'fk'=>['processo.proces_proced_cod','encerramento_aplicabilidade.enca_proced_cod'],
            'pattern'=>'proced_cod','reserved'=>[0,800,999,100],
        ];
    }
    if ($module !== 'descritivos') throw new LogicException('Módulo inválido.');
    return [
        'table'=>'descritivos','key'=>'descr_cod','name'=>'descr_nome',
        'title'=>'Gestão de Descritivos','label'=>'Descritivo',
        'index'=>'descritivosIndex.php','crud'=>'crudDescritivo.php',
        'fields'=>[
            'Identificação'=>[
                'descr_nome'=>['Designação','text',255],
                'descr_obs'=>['Observações','text',50],
            ],
            'Classificação'=>[
                'descr_fase'=>['Fase','text',100],
                'descr_fase_prj'=>['Fase do projeto','text',255],
                'descr_fase_processo'=>['Estado do processo associado','int',2147483647,-2147483648,'0'],
            ],
            'Controlo documental'=>[
                'descr_ctrl_fase'=>['Fase documental','text',30],
                'descr_ctrl_natureza'=>['Natureza','int',255,0,'0'],
                'descr_ctrl_ordem'=>['Ordem na fase','int',65535,0,'0'],
            ],
            'Prazos e avisos'=>[
                'descr_aviso_dias_passados'=>['Dias até aviso','int',2147483647,0,'0'],
                'descr_aviso_precedente'=>['Aviso precedente (valor existente)','int',2147483647,-2147483648,'0'],
            ],
        ],
        'selects'=>['descr_fase','descr_ctrl_fase','descr_ctrl_natureza','descr_fase_prj'],
        'search'=>['descr_nome','descr_obs','descr_ctrl_fase'],
        'filters'=>['descr_ctrl_fase'=>'Fase documental','descr_ctrl_natureza'=>'Natureza','descr_fase'=>'Fase'],
        'columns'=>['descr_fase'=>'Fase','descr_ctrl_fase'=>'Fase documental','descr_ctrl_natureza'=>'Natureza','descr_ctrl_ordem'=>'Ordem'],
        'refs'=>[
            'Estados de processos'=>['processo','proces_estado'],
            'Histórico'=>['historico','historico_descr_cod'],
            'Checklist'=>['checklist','list_descr_cod'],
            'Regras da matriz'=>['controlo_documental_regras','cdr_descr_cod'],
            'Exceções da matriz'=>['controlo_documental_excecoes','cde_descr_cod'],
            'Regras de encerramento'=>['encerramento_regras','enc_descr_cod'],
            'Encerramentos'=>['processo_encerramento','encerra_descr_cod'],
            'Backup das regras'=>['mcd_v2_backup_regras','cdr_descr_cod'],
            'Backup das exceções'=>['mcd_v2_backup_excecoes','cde_descr_cod'],
            'Fase de outros descritivos'=>['descritivos','descr_fase_processo'],
            'Aviso precedente (possível referência)'=>['descritivos','descr_aviso_precedente'],
        ],
        'fk'=>['encerramento_regras.enc_descr_cod','historico.historico_descr_cod','processo.proces_estado'],
        'pattern'=>'descr_cod','reserved'=>[0,199,200,201,202,203,205,206,207,208,210,214,215,219,220,221,224,225,250,251,252,253,254,255,256,257,259,999],
    ];
}
function mdH($value): string {return htmlspecialchars((string)($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');}
function mdValue($value): string {return $value === null || (string)$value === '' ? '—' : (string)$value;}
function mdInput(array $source, string $key, string $default=''): string {
    $s=$source[$key] ?? $default;
    if (!is_string($s) || !preg_match('//u',$s)) throw new InvalidArgumentException('Parâmetro inválido.');
    return $s;
}
function mdInt(string $s,int $min,int $max): int {
    $n=filter_var($s,FILTER_VALIDATE_INT,['options'=>['min_range'=>$min,'max_range'=>$max]]);
    if ($n===false) throw new InvalidArgumentException('Número inteiro fora do intervalo permitido.');
    return $n;
}
function mdURL(string $file,array $params=[]): string {return $file . ($params ? '?'.http_build_query($params,'','&',PHP_QUERY_RFC3986) : '');}
function mdSeal(array $row): string {ksort($row);return hash('sha256',json_encode($row,JSON_THROW_ON_ERROR));}
function mdFields(array $cfg): array {return array_merge(...array_values($cfg['fields']));}
function mdRow(PDO $db,array $cfg,int $id,bool $lock=false): ?array {
    $cols=array_merge([$cfg['key']],array_keys(mdFields($cfg)));
    $q=$db->prepare('SELECT '.implode(',',$cols).' FROM '.$cfg['table'].' WHERE '.$cfg['key'].'=?'.($lock?' FOR UPDATE':''));
    $q->execute([$id]);return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}
function mdValidate(array $cfg,array $post,?array $old): array {
    $values=[];
    foreach (mdFields($cfg) as $col=>$def) {
        if (!array_key_exists($col,$post)) throw new InvalidArgumentException('Campo em falta: '.$def[0]);
        $raw=mdInput($post,$col);$s=trim($raw);
        if ($old!==null && $raw===(string)($old[$col]??'')) {$values[$col]=$old[$col];continue;}
        if ($col===$cfg['name'] && $s==='') throw new InvalidArgumentException('A designação é obrigatória.');
        if ($s==='') {$values[$col]=null;continue;}
        try {
            if ($def[1]==='text') {
                if (preg_match_all('/./us',$s)>$def[2] || preg_match('/[\x{10000}-\x{10FFFF}]/u',$s)) throw new InvalidArgumentException('Comprimento ou caracteres inválidos (utf8mb3).');
                $values[$col]=$s;
            } elseif ($def[1]==='int') {
                $values[$col]=mdInt($s,$def[3],$def[2]);
            } else {
                // DECIMAL(10,2): oito dígitos inteiros, sem separadores de milhares.
                // Preservar decimal como texto; não converter para float.
                $s=str_replace(',','.',$s);
                if (!preg_match('/^[0-9]{1,8}(?:\.[0-9]{1,2})?$/D',$s)) throw new InvalidArgumentException('Valor de 0 a 99999999,99.');
                $values[$col]=$s;
            }
        } catch (InvalidArgumentException $e) {throw new InvalidArgumentException($def[0].': '.$e->getMessage());}
    }
    return $values;
}
function mdProtected(array $cfg,int $id): bool {return $id<=0 || in_array($id,$cfg['reserved'],true);}

// A descontinuação preserva o catálogo histórico, mesmo sem referências.
function mdDiscontinued(array $cfg,array $row): bool {
    return $cfg['table']==='descritivos' && (int)($row['descr_ctrl_natureza']??0)===9;
}

// Informação adicional conhecida: confirmar existência sem presumir esquema.
function mdRefs(PDO $db,array $cfg): array {
    $refs=$cfg['refs'];
    if ($cfg['table']==='descritivos') {
        $q=$db->query("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='processo_documentos' AND COLUMN_NAME='doc_descr_cod'");
        if ((int)$q->fetchColumn()===1) $refs['Documentos']=['processo_documentos','doc_descr_cod'];
        else {
            $q=$db->query("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='processo_documentos'");
            if ((int)$q->fetchColumn()!==0) throw new InvalidArgumentException('Estrutura dos documentos por confirmar.');
        }
    }
    return $refs;
}
function mdRefCounts(PDO $db,array $refs,int $id): array {
    $counts=[];
    foreach ($refs as $label=>[$t,$c]) {
        try {$q=$db->prepare("SELECT COUNT(*) FROM `$t` WHERE `$c`=?");$q->execute([$id]);$counts[$label]=(int)$q->fetchColumn();}
        catch (Throwable $e) {$counts[$label]=null;error_log('[Dados mestre] Dependência indisponível: '.$t.'.'.$c);}
    }
    return $counts;
}
function mdDeleteGuard(PDO $db,array $cfg,int $id): void {
    if (mdProtected($cfg,$id)) throw new InvalidArgumentException('Código reservado ou não positivo: eliminação bloqueada.');
    $refs=mdRefs($db,$cfg);
    $known=[$cfg['table'].'.'.$cfg['key']];
    $tables=[$cfg['table']];
    foreach ($refs as [$t,$c]) {$known[]="$t.$c";$tables[]=$t;}
    $q=$db->prepare("SELECT TABLE_NAME,COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND LOCATE(?,COLUMN_NAME)>0");
    $q->execute([$cfg['pattern']]);
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) if (!in_array($r['TABLE_NAME'].'.'.$r['COLUMN_NAME'],$known,true)) throw new InvalidArgumentException('Possível dependência adicional; eliminação bloqueada.');
    $q=$db->prepare("SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_COLUMN_NAME,(TABLE_SCHEMA=DATABASE()) AS local_schema FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME=?");
    $q->execute([$cfg['table']]);$detected=[];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $path=$r['TABLE_NAME'].'.'.$r['COLUMN_NAME'];
        if ((int)$r['local_schema']!==1 || $r['REFERENCED_COLUMN_NAME']!==$cfg['key'] || !in_array($path,$cfg['fk'],true)) throw new InvalidArgumentException('Chave estrangeira adicional; eliminação bloqueada.');
        $detected[]=$path;
    }
    if (array_diff($cfg['fk'],$detected)) throw new InvalidArgumentException('Metadados de chaves estrangeiras incompletos; eliminação bloqueada.');
    $tables=array_values(array_unique($tables));
    $q=$db->prepare("SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (".implode(',',array_fill(0,count($tables),'?')).")");
    $q->execute($tables);$engines=$q->fetchAll(PDO::FETCH_KEY_PAIR);
    foreach ($tables as $t) if (strcasecmp((string)($engines[$t]??''),'InnoDB')!==0) throw new InvalidArgumentException('Não foi possível assegurar a verificação transacional das dependências.');
    foreach ($refs as $label=>[$t,$c]) {
        $q=$db->prepare("SELECT 1 FROM `$t` WHERE `$c`=? LIMIT 1 FOR UPDATE");$q->execute([$id]);
        if ($q->fetchColumn()!==false) throw new InvalidArgumentException('Eliminação impedida: existem registos em '.$label.'.');
    }
}

// A pesquisa e os helpers da ficha partilham a mesma origem de opções.
function mdDistinctOptions(PDO $db,array $cfg,string $col): array {
    $allowed=array_merge(array_keys($cfg['filters']),$cfg['selects']??[]);
    if (!in_array($col,$allowed,true)) throw new LogicException('Campo de opções inválido.');
    $q=$db->query("SELECT DISTINCT $col FROM ".$cfg['table']." WHERE $col IS NOT NULL AND CAST($col AS CHAR)<>'' ORDER BY $col");
    return array_map('strval',$q->fetchAll(PDO::FETCH_COLUMN));
}
function mdSelectOptions(PDO $db,array $cfg): array {
    $options=[];
    foreach ($cfg['selects']??[] as $col) {
        $options[$col]=$col==='descr_ctrl_natureza'
            ? array_map('strval',array_keys(mdDocumentNatures()))
            : mdDistinctOptions($db,$cfg,$col);
    }
    return $options;
}
// Conservar o valor histórico literal, mesmo quando a collation de DISTINCT
// agrega duas variantes (ex.: Activo/activo) ou a lista já não o apresenta.
function mdChoices(array $options,$current): array {
    $value=(string)($current??'');
    if ($value!==''&&!in_array($value,$options,true)) $options[]=$value;
    return $options;
}
function mdValidateSelections(array $cfg,array $post,?array $old,array $options,array $values): array {
    foreach ($cfg['selects']??[] as $col) {
        $raw=mdInput($post,$col);
        if ($old!==null && $raw===(string)($old[$col]??'')) continue;
        if ($raw==='') continue; // NULL permitido pela estrutura atual.
        if (!array_key_exists($col,$options)||!in_array($raw,$options[$col],true)) {
            throw new InvalidArgumentException(mdFields($cfg)[$col][0].': selecione uma opção existente.');
        }
        // Para textos, conservar a classificação exata da opção, não trim().
        // Os inteiros continuam a usar a validação e conversão de mdValidate.
        if (mdFields($cfg)[$col][1]==='text') $values[$col]=$raw;
    }
    return $values;
}

function mdParams(array $cfg): array {
    $q=trim(mdInput($_GET,'q'));
    if (preg_match_all('/./us',$q)>100) throw new InvalidArgumentException('Pesquisa demasiado longa.');
    $params=['q'=>$q];
    foreach ($cfg['filters'] as $col=>$label) {
        $v=mdInput($_GET,$col);
        if (preg_match_all('/./us',$v)>255) throw new InvalidArgumentException('Filtro inválido.');
        $params[$col]=$v;
    }
    $k=mdInput($_GET,'k');
    if (!in_array($k,['','ativos','revogados','geral','especiais','movimentos','estados','documental'],true)) $k='';
    if ($cfg['table']==='procedimento' && in_array($k,['movimentos','estados','documental'],true)) $k='';
    if ($cfg['table']==='descritivos' && in_array($k,['ativos','revogados','geral','especiais'],true)) $k='';
    $params['k']=$k;
    if ($cfg['table']==='descritivos') {
        // '' = painel inicial; 'todos' = listagem completa; 'p:' = sem fase.
        $phase=mdInput($_GET,'fase');
        if ($phase!==''&&$phase!=='todos'&&
            (!str_starts_with($phase,'p:')||preg_match_all('/./us',substr($phase,2))>30)) {
            throw new InvalidArgumentException('Fase documental inválida.');
        }
        $params['fase']=$phase;
    }
    $params['n']=mdInput($_GET,'n','25')==='50'?'50':'25';
    $page=mdInput($_GET,'p','1');
    $params['p']=ctype_digit($page)&&strlen($page)<=8 ? max(1,(int)$page):1;
    return $params;
}
// Classificação visual, sem alterar proced_estado ou os códigos históricos.
function mdProcedureGroupSQL(): string {
    return "CASE WHEN LOWER(TRIM(proced_estado)) IN ('activo','ativo') THEN 0
                 WHEN LOWER(TRIM(proced_estado))='revogado' THEN 2
                 ELSE 1 END";
}
// Mesma sequência e designações da aplicação de controlo documental.
function mdDocumentPhases(): array {
    return [
        'ENQ'=>'Enquadramento',
        'PROC'=>'Procedimento',
        'ADJ'=>'Adjudicação',
        'CTR'=>'Contrato',
        'PREP'=>'Preparação da execução',
        'EXEC'=>'Execução',
        'FINAN'=>'Financiamento',
        'GAR'=>'Garantia',
        'CF'=>'Contas finais',
        'OUT'=>'Outros movimentos',
    ];
}
// Apresentação de classificações: os valores persistidos nunca são traduzidos.
function mdDocumentNatures(): array {
    return [
        0=>'Não abrangido',
        1=>'Marco principal',
        2=>'Condicional',
        3=>'Eventual',
        4=>'Informativo',
        9=>'Descontinuado',
    ];
}
function mdFieldLabel(string $col,$value): string {
    if ($col==='descr_ctrl_natureza') {
        if ($value===null||(string)$value==='') return 'Não definido';
        $code=(string)$value;
        return mdDocumentNatures()[$code]??('Natureza não identificada ('.$code.')');
    }
    if ($col==='descr_ctrl_fase') {
        $code=strtoupper(trim((string)($value??'')));
        if ($code==='') return 'Sem fase documental';
        return mdDocumentPhases()[$code]??('Outra fase documental ('.$code.')');
    }
    return mdValue($value);
}
function mdDocumentGroupSQL(): string {
    return "CAST(COALESCE(UPPER(TRIM(descr_ctrl_fase)),'') AS BINARY)";
}
function mdDocumentOrderSQL(): string {
    $cases=[];$i=1;
    // Os códigos provêm exclusivamente da configuração interna.
    foreach (array_keys(mdDocumentPhases()) as $code) $cases[]="WHEN '$code' THEN ".$i++;
    return 'CASE '.mdDocumentGroupSQL().' '.implode(' ',$cases)." WHEN '' THEN 99 ELSE 90 END";
}
// Contagens globais: mesma normalização de fase da listagem.
function mdDocumentCards(PDO $db): array {
    $labels=mdDocumentPhases();
    $counts=array_fill_keys(array_keys($labels),0);
    $counts['']=0;
    $extra=[];
    $sql='SELECT '.mdDocumentGroupSQL().' AS md_fase_grupo, COUNT(*) AS total FROM descritivos GROUP BY md_fase_grupo';
    foreach ($db->query($sql)->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $code=(string)$row['md_fase_grupo'];
        if (array_key_exists($code,$counts)) $counts[$code]=(int)$row['total'];
        else $extra[$code]=(int)$row['total'];
    }
    ksort($extra,SORT_STRING);
    $cards=[];
    foreach ($labels as $code=>$label) $cards[]=['key'=>'p:'.$code,'label'=>$label,'code'=>$code,'total'=>$counts[$code]];
    foreach ($extra as $code=>$total) $cards[]=['key'=>'p:'.$code,'label'=>'Outra fase documental','code'=>(string)$code,'total'=>$total];
    $cards[]=['key'=>'p:','label'=>'Sem fase documental','code'=>'','total'=>$counts['']];
    return $cards;
}
function mdDocumentShowList(array $cfg,array $params): bool {
    if ($params['fase']!==''||$params['q']!==''||$params['k']!=='') return true;
    foreach ($cfg['filters'] as $col=>$label) if ($params[$col]!=='') return true;
    return false;
}
function mdKPIs(array $cfg): array {
    if ($cfg['table']==='procedimento') return [
        ''=>['Total','1=1'],
        'ativos'=>['Ativos',"LOWER(TRIM(proced_estado)) IN ('activo','ativo')"],
        'revogados'=>['Revogados',"LOWER(TRIM(proced_estado))='revogado'"],
        'geral'=>['Regime Geral',"proced_regime='Geral'"],
        'especiais'=>['Setores Especiais',"proced_regime='Setores Especiais'"],
    ];
    // Convenção visual baseada na codificação existente, não é uma regra de negócio.
    return [
        ''=>['Total','1=1'],
        'movimentos'=>['Movimentos (0–198)','descr_cod BETWEEN 0 AND 198'],
        'estados'=>['Estados (199–225)','descr_cod BETWEEN 199 AND 225'],
        'documental'=>['Com fase documental',"COALESCE(TRIM(descr_ctrl_fase),'')<>''"],
    ];
}
function mdHead(array $cfg,string $title): void {
    ?>
<!doctype html>
<html lang="pt-PT">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?=mdH($title)?> · Compras</title>
    <link rel="stylesheet" href="<?=ADMIN_CSS?>">
</head>
<body>
<?php adminCabecalho('Dados mestre / '.$cfg['label']); ?>
<main class="admin-page">
    <?php
}
function mdFoot(): void {echo '</main></body></html>';}
function mdError(string $message): void {?>
    <p class="notice danger" role="alert"><?=mdH($message)?></p>
<?php }
function mdRun(string $module,string $page): void {
    $cfg=mdConfig($module);$params=[];$db=null;
    try {
        $method=$_SERVER['REQUEST_METHOD']??'GET';
        if (!in_array($method,$page==='list'?['GET']:['GET','POST'],true)) {
            http_response_code(405);header('Allow: '.($page==='list'?'GET':'GET, POST'));exit('Método inválido.');
        }
        $params=mdParams($cfg);
        require __DIR__.'/../../global/config/mysqlConnectAdmin.php';
        if (!isset($mysqlConn)||!$mysqlConn instanceof PDO) throw new RuntimeException('Ligação indisponível.');
        $db=$mysqlConn;
        $db->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
        $db->setAttribute(PDO::ATTR_EMULATE_PREPARES,false);
        if ($page==='list') mdList($db,$cfg,$params);
        else mdRecord($db,$cfg,$params,$method);
    } catch (Throwable $e) {
        if ($db instanceof PDO && $db->inTransaction()) $db->rollBack();
        http_response_code($e instanceof InvalidArgumentException?400:500);
        error_log('[Dados mestre '.$module.'] '.get_class($e).' / '.$e->getCode());
        mdHead($cfg,$cfg['title']);
        echo '<h1>'.mdH($cfg['title']).'</h1>';
        mdError($e instanceof InvalidArgumentException?$e->getMessage():'Não foi possível carregar o módulo. Confirme a ligação, o esquema e as permissões.');
        echo '<a href="'.mdH(ADMIN_BASE.'dadosMestre/indexDadosMestre.php').'">Voltar a Dados mestre</a>';
        mdFoot();
    }
}
function mdList(PDO $db,array $cfg,array $params): void {
    $groupProcedures=$cfg['table']==='procedimento';
    $kpis=mdKPIs($cfg);$totals=[];
    $phaseCards=$groupProcedures?[]:mdDocumentCards($db);
    $showList=$groupProcedures||mdDocumentShowList($cfg,$params);
    if ($groupProcedures) foreach ($kpis as $key=>[$label,$condition]) {
        $totals[$key]=(int)$db->query('SELECT COUNT(*) FROM '.$cfg['table'].' WHERE '.$condition)->fetchColumn();
    }
    $options=[];$where=[];$args=[];
    if ($params['q']!=='') {
        $like='%'.strtr($params['q'],['!'=>'!!','%'=>'!%','_'=>'!_']).'%';
        $parts=["CAST(".$cfg['key']." AS CHAR) LIKE ? ESCAPE '!'"];$args[]=$like;
        foreach ($cfg['search'] as $col) {$parts[]="$col LIKE ? ESCAPE '!'";$args[]=$like;}
        $where[]='('.implode(' OR ',$parts).')';
    }
    foreach ($cfg['filters'] as $col=>$label) {
        $options[$col]=mdDistinctOptions($db,$cfg,$col);
        if ($col==='descr_ctrl_natureza') {
            $options[$col]=array_values(array_unique(array_merge(array_map('strval',array_keys(mdDocumentNatures())),$options[$col])));
        }
        if ($params[$col]!=='') {
            if ($col==='descr_ctrl_natureza') mdInt($params[$col],0,255);
            $where[]="$col=?";$args[]=$params[$col];
        }
    }
    $where[]=$kpis[$params['k']][1];
    if (!$groupProcedures && str_starts_with($params['fase'],'p:')) {
        $where[]=mdDocumentGroupSQL().'=CAST(? AS BINARY)';
        $args[]=substr($params['fase'],2);
    }
    $from=' FROM '.$cfg['table'].' WHERE '.implode(' AND ',$where);
    $total=0;$rows=[];
    if ($showList) {
        $q=$db->prepare('SELECT COUNT(*)'.$from);$q->execute($args);$total=(int)$q->fetchColumn();
    }
    $size=(int)$params['n'];$max=max(1,(int)ceil($total/$size));$params['p']=min($max,$params['p']);
    $offset=($params['p']-1)*$size;
    $cols=array_merge([$cfg['key'],$cfg['name']],array_keys($cfg['columns']));
    // Ordenar antes de LIMIT/OFFSET: nenhum revogado surge antes dos ativos noutra página.
    $select=implode(',',$cols);
    if ($groupProcedures) {
        $select.=', '.mdProcedureGroupSQL().' AS md_estado_grupo';
        $order='md_estado_grupo, '.$cfg['key'];
    } else {
        $select.=', '.mdDocumentGroupSQL().' AS md_fase_grupo';
        $order=mdDocumentOrderSQL().', md_fase_grupo, '.$cfg['key'].' ASC';
    }
    if ($showList) {
        $q=$db->prepare('SELECT '.$select.$from.' ORDER BY '.$order." LIMIT $size OFFSET $offset");
        $q->execute($args);$rows=$q->fetchAll(PDO::FETCH_ASSOC);
    }
    $flash=$_SESSION['md_flash_'.$cfg['table']]??'';unset($_SESSION['md_flash_'.$cfg['table']]);
    mdHead($cfg,$cfg['title']);
    ?>
    <div class="between admin-page-title">
        <h1><?=mdH($cfg['title'])?></h1>
        <div class="admin-actions">
            <a href="<?=ADMIN_BASE?>dadosMestre/indexDadosMestre.php">Voltar a Dados mestre</a>
            <a class="primary admin-button" href="<?=mdH(mdURL($cfg['crud'],$params+['mode'=>'new']))?>">Criar <?=mdH(strtolower($cfg['label']))?></a>
        </div>
    </div>
    <?php if ($flash!==''): ?><p class="notice success" role="status"><?=mdH($flash)?></p><?php endif; ?>
    <?php if ($groupProcedures): ?>
    <div class="admin-kpis <?=count($kpis)===5?'admin-kpis--5':''?>">
    <?php foreach ($kpis as $key=>[$label,$condition]): ?>
        <a class="admin-kpi <?=$params['k']===$key?'admin-kpi-selected':''?>" href="<?=mdH(mdURL($cfg['index'],['k'=>$key,'n'=>$params['n']]))?>">
            <strong><?=$totals[$key]?></strong><span><?=mdH($label)?></span>
        </a>
    <?php endforeach; ?>
    </div>
    <?php else: ?>
        <div class="between admin-phase-toolbar">
            <h2>Fases documentais</h2>
            <div class="admin-actions">
                <a href="<?=mdH(mdURL($cfg['index'],['fase'=>'todos','n'=>$params['n']]))?>">Ver todos (<?=array_sum(array_column($phaseCards,'total'))?>)</a>
                <?php if ($showList): ?><a href="<?=mdH(mdURL($cfg['index'],['n'=>$params['n']]))?>">Voltar às fases</a><?php endif; ?>
            </div>
        </div>
        <div class="admin-kpis admin-phase-cards">
            <?php foreach ($phaseCards as $card):
                $selected=$params['fase']===$card['key'];
                $url=mdURL($cfg['index'],['fase'=>$card['key'],'n'=>$params['n']]);
            ?>
                <a class="admin-kpi <?=$selected?'admin-kpi-selected':''?>" href="<?=mdH($url)?>" <?=$selected?'aria-current="true"':''?>>
                    <strong><?=$card['total']?></strong>
                    <span><?=mdH($card['label'])?></span>
                    <?php if ($card['code']!==''&&!array_key_exists($card['code'],mdDocumentPhases())): ?><small class="admin-phase-code"><?=mdH($card['code'])?></small><?php endif; ?>
                </a>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>
    <section class="panel admin-search-panel">
        <form method="get" action="<?=mdH($cfg['index'])?>" class="admin-form-grid">
            <div class="admin-field-wide"><label for="q">Pesquisa por código ou designação</label><input id="q" name="q" type="search" maxlength="100" value="<?=mdH($params['q'])?>"></div>
            <?php foreach ($cfg['filters'] as $col=>$label):
                // Os cartões substituem o filtro habitual de fase. Manter
                // filtros antigos visíveis quando vierem de URLs anteriores.
                if (!$groupProcedures&&$col==='descr_ctrl_fase'&&$params[$col]==='') continue;
            ?>
                <div><label for="<?=mdH($col)?>"><?=mdH($label)?></label>
                    <select id="<?=mdH($col)?>" name="<?=mdH($col)?>">
                        <option value="">Todos</option>
                        <?php if ($params[$col]!=='' && !in_array($params[$col],array_map('strval',$options[$col]),true)): ?><option selected value="<?=mdH($params[$col])?>"><?=mdH(mdFieldLabel($col,$params[$col]))?></option><?php endif; ?>
                        <?php foreach ($options[$col] as $v): ?><option value="<?=mdH($v)?>" <?=$params[$col]===(string)$v?'selected':''?>><?=mdH(mdFieldLabel($col,$v))?></option><?php endforeach; ?>
                    </select>
                </div>
            <?php endforeach; ?>
            <div><label for="n">Registos por página</label><select name="n" id="n"><option value="25" <?=$size===25?'selected':''?>>25</option><option value="50" <?=$size===50?'selected':''?>>50</option></select></div>
            <input type="hidden" name="k" value="<?=mdH($params['k'])?>">
            <?php if (!$groupProcedures): ?><input type="hidden" name="fase" value="<?=mdH($params['fase'])?>"><?php endif; ?>
            <div class="admin-form-actions admin-field-wide"><button class="primary" type="submit">Pesquisar</button><a href="<?=mdH($groupProcedures?$cfg['index']:mdURL($cfg['index'],['fase'=>$params['fase'],'n'=>$params['n']]))?>">Limpar</a></div>
        </form>
        <?php if (!$showList): ?>
            <p class="muted">Selecione uma fase documental para consultar os descritivos, ou utilize a pesquisa.</p>
        <?php else: ?>
        <div class="admin-list-summary"><strong><?=$total?></strong> Registos encontrados</div>
        <?php if ($groupProcedures && $rows):
            $groups=[0=>[],1=>[],2=>[]];
            foreach ($rows as $row) $groups[(int)$row['md_estado_grupo']][]=$row;
            $groupLabels=[0=>'Procedimentos ativos',1=>'Outros estados / por definir',2=>'Procedimentos revogados'];
            $groupStyles=[0=>'success',1=>'neutral',2=>'danger'];
            foreach ($groups as $group=>$groupRows):
                if (!$groupRows) continue;
        ?>
            <section class="admin-list-group" aria-labelledby="procedure-group-<?=$group?>">
                <h2 id="procedure-group-<?=$group?>" class="admin-list-group-title admin-list-group-title--<?=$groupStyles[$group]?>"><?=mdH($groupLabels[$group])?></h2>
                <?php mdRenderListTable($cfg,$params,$cols,$groupRows,$groupStyles[$group]); ?>
            </section>
        <?php endforeach; elseif (!$groupProcedures && $rows):
            // A consulta já vem ordenada globalmente por fase, ordem e código.
            $groups=[];$phaseLabels=mdDocumentPhases();$groupIndex=0;
            foreach ($rows as $row) $groups[(string)$row['md_fase_grupo']][]=$row;
            foreach ($groups as $phase=>$groupRows):
                $phase=(string)$phase;
                $known=array_key_exists($phase,$phaseLabels);
                $title=mdFieldLabel('descr_ctrl_fase',$phase);
                $style=$known&&$phase!=='OUT'?'phase':'neutral';
                $groupIndex++;
        ?>
            <section class="admin-list-group" aria-labelledby="document-group-<?=$groupIndex?>">
                <h2 id="document-group-<?=$groupIndex?>" class="admin-list-group-title admin-list-group-title--<?=$style?>"><?=mdH($title)?></h2>
                <?php mdRenderListTable($cfg,$params,$cols,$groupRows,$style); ?>
            </section>
        <?php endforeach; else: ?>
            <?php mdRenderListTable($cfg,$params,$cols,$rows); ?>
        <?php endif; ?>
        <div class="between admin-list-summary">
            <span>Página <?=$params['p']?> de <?=$max?></span>
            <div class="admin-actions">
            <?php if ($params['p']>1): ?><a href="<?=mdH(mdURL($cfg['index'],array_replace($params,['p'=>$params['p']-1])))?>">Anterior</a><?php endif; ?>
            <?php if ($params['p']<$max): ?><a href="<?=mdH(mdURL($cfg['index'],array_replace($params,['p'=>$params['p']+1])))?>">Seguinte</a><?php endif; ?>
            </div>
        </div>
        <?php endif; ?>
    </section>
    <?php mdFoot();
}
// A mesma tabela base serve listas normais e listas agrupadas.
// Os estilos semânticos só são aplicados quando existe um grupo.
function mdRenderListTable(array $cfg,array $params,array $cols,array $rows,?string $groupStyle=null): void {
    ?>
        <div class="table-wrap">
            <table class="admin-table-compact<?=$groupStyle!==null?' admin-table-grouped':''?>">
                <?php if ($groupStyle!==null): ?>
                    <colgroup>
                        <?php if ($cfg['table']==='descritivos'): ?>
                            <col class="admin-col-key"><col class="admin-col-name">
                            <col class="admin-col-category"><col class="admin-col-mode">
                            <col class="admin-col-type"><col class="admin-col-action"><col class="admin-col-action">
                        <?php else: ?>
                            <col class="admin-col-key"><col class="admin-col-name">
                            <col class="admin-col-category"><col class="admin-col-type">
                            <col class="admin-col-mode"><col class="admin-col-state"><col class="admin-col-action">
                        <?php endif; ?>
                    </colgroup>
                <?php endif; ?>
                <thead><tr><th scope="col">Código</th><th scope="col">Designação</th><?php foreach ($cfg['columns'] as $label): ?><th scope="col"><?=mdH($label)?></th><?php endforeach; ?><th scope="col">Ação</th></tr></thead>
                <tbody>
                <?php foreach ($rows as $row): ?>
                    <tr><td><?=mdH($row[$cfg['key']])?></td><td class="admin-cell-wrap"><strong><?=mdH(mdValue($row[$cfg['name']]))?></strong></td>
                    <?php foreach ($cfg['columns'] as $col=>$label): ?><td>
                        <?php if ($groupStyle!==null&&in_array($col,['proced_estado','descr_ctrl_fase'],true)): ?>
                            <span class="admin-status admin-status--<?=mdH($groupStyle)?>"><?=mdH(mdFieldLabel($col,$row[$col]))?></span>
                        <?php elseif ($col==='descr_ctrl_natureza'): ?>
                            <span class="admin-status admin-status--<?=in_array((string)$row[$col],['1','2','3'],true)?'phase':'neutral'?>"><?=mdH(mdFieldLabel($col,$row[$col]))?></span>
                        <?php else: ?><?=mdH(mdFieldLabel($col,$row[$col]))?><?php endif; ?>
                    </td><?php endforeach; ?>
                    <td><a class="edit" href="<?=mdH(mdURL($cfg['crud'],$params+['id'=>$row[$cfg['key']]]))?>">Consultar</a></td></tr>
                <?php endforeach; ?>
                <?php if (!$rows): ?><tr><td colspan="<?=count($cols)+1?>">Nenhum registo encontrado.</td></tr><?php endif; ?>
                </tbody>
            </table>
        </div>
    <?php
}

function mdRecord(PDO $db,array $cfg,array $params,string $method): void {
    $mode=mdInput($_GET,'mode','view');
    if (!in_array($mode,['new','view','edit'],true)) throw new InvalidArgumentException('Modo inválido.');
    $id=$mode==='new'?null:mdInt(mdInput($_GET,'id'),-2147483648,2147483647);
    $error='';$display=[];$row=null;$counts=[];$commitStarted=false;
    $fields=mdFields($cfg);
    if ($method==='POST') {
        $csrf=$_POST['csrf']??null;
        if (!is_string($csrf)||!hash_equals($_SESSION['admin_csrf'],$csrf)) {http_response_code(403);exit('Pedido não autorizado.');}
        $op=mdInput($_POST,'op');
        if (['new'=>'create','edit'=>'update','view'=>'delete'][$mode]!==$op) throw new InvalidArgumentException('Operação inválida.');
        try {
            if ($op==='create') {
                $newId=mdInt(trim(mdInput($_POST,$cfg['key'])),1,2147483647);
                if (mdProtected($cfg,$newId)) throw new InvalidArgumentException('Código reservado. Selecione outro código.');
                $v=[$cfg['key']=>$newId]+mdValidateSelections($cfg,$_POST,null,mdSelectOptions($db,$cfg),mdValidate($cfg,$_POST,null));
                $db->beginTransaction();
                $q=$db->prepare('INSERT INTO '.$cfg['table'].' ('.implode(',',array_keys($v)).') VALUES ('.implode(',',array_fill(0,count($v),'?')).')');
                $q->execute(array_values($v));$commitStarted=true;$db->commit();
                $_SESSION['md_flash_'.$cfg['table']]='Registo criado.';
                header('Location: '.mdURL($cfg['crud'],$params+['id'=>$newId]),true,303);exit;
            }
            if (mdInput($_POST,'id')!==(string)$id) throw new InvalidArgumentException('Código inconsistente.');
            if ($op==='delete') {
                if (mdInput($_POST,'confirmar')!=='1'||trim(mdInput($_POST,'confirmacao_codigo'))!==(string)$id) throw new InvalidArgumentException('Confirme a eliminação e escreva o código.');
                $db->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
            }
            $db->beginTransaction();
            $locked=mdRow($db,$cfg,$id,true);
            if ($locked===null||!hash_equals(mdSeal($locked),mdInput($_POST,'selo'))) throw new InvalidArgumentException('Registo alterado entretanto. Reveja os valores atuais.');
            if ($op==='update') {
                if (mdInput($_POST,'confirmar_impacto')!=='1') throw new InvalidArgumentException('Confirme o impacto da alteração nos registos associados.');
                $v=mdValidateSelections($cfg,$_POST,$locked,mdSelectOptions($db,$cfg),mdValidate($cfg,$_POST,$locked));
                $set=array_map(static fn($c)=>$c.'=?',array_keys($v));
                $q=$db->prepare('UPDATE '.$cfg['table'].' SET '.implode(',',$set).' WHERE '.$cfg['key'].'=?');
                $q->execute(array_merge(array_values($v),[$id]));
                $commitStarted=true;$db->commit();
                $_SESSION['md_flash_'.$cfg['table']]='Registo atualizado.';
                header('Location: '.mdURL($cfg['crud'],$params+['id'=>$id]),true,303);exit;
            }
            if (mdDiscontinued($cfg,$locked)) throw new InvalidArgumentException('Descritivo descontinuado: conservar para consulta histórica.');
            mdDeleteGuard($db,$cfg,$id);
            $q=$db->prepare('DELETE FROM '.$cfg['table'].' WHERE '.$cfg['key'].'=?');
            $q->execute([$id]);if ($q->rowCount()!==1) throw new RuntimeException('Eliminação não confirmada.');
            $commitStarted=true;$db->commit();
            $_SESSION['md_flash_'.$cfg['table']]='Registo eliminado.';
            header('Location: '.mdURL($cfg['index'],$params),true,303);exit;
        } catch (Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            error_log('[Dados mestre CRUD '.$cfg['table'].'] '.get_class($e).' / '.$e->getCode());
            if ($commitStarted) $error='Resultado da gravação não confirmado. Consulte os dados antes de repetir.';
            elseif ($e instanceof InvalidArgumentException) $error=$e->getMessage();
            elseif ($e instanceof PDOException && (int)($e->errorInfo[1]??0)===1062) $error='Código já existente.';
            else $error='Operação não concluída. Confirme permissões, dependências e o estado atual dos dados.';
            if ($mode==='new') foreach (array_merge([$cfg['key']],array_keys($fields)) as $col) if (isset($_POST[$col])&&is_string($_POST[$col])) $display[$col]=$_POST[$col];
        }
    }
    $refs=[];$activeRules=null;
    if ($mode!=='new') {
        $row=mdRow($db,$cfg,$id);
        if ($row===null) {http_response_code(404);$error=$error?:'Registo não encontrado.';}
        else {
            $display=$row;
            try {$refs=mdRefs($db,$cfg);$counts=mdRefCounts($db,$refs,$id);}
            catch (Throwable $e) {$counts=['Verificação indisponível'=>null];$error=$error?:'Dependências não puderam ser verificadas.';}
            try {
                $col=$cfg['table']==='procedimento'?'cdr_proced_cod':'cdr_descr_cod';
                $q=$db->prepare("SELECT COUNT(*) FROM controlo_documental_regras WHERE $col=? AND cdr_ativo=1");
                $q->execute([$id]);$activeRules=(int)$q->fetchColumn();
            } catch (Throwable $e) {error_log('[Dados mestre] Contagem de regras ativas indisponível.');}

        }
    }
    $selectOptions=($mode==='new'||($row&&$mode==='edit'))?mdSelectOptions($db,$cfg):[];
    $canDelete=$row!==null&&!mdDiscontinued($cfg,$row)&&!mdProtected($cfg,$id)&&$counts&&count($refs)===count($counts)&&count(array_filter($counts,static fn($v)=>$v!==0))===0;
    $back=mdURL($cfg['index'],$params);
    $view=$id===null?$back:mdURL($cfg['crud'],$params+['id'=>$id]);
    $edit=mdURL($cfg['crud'],$params+['id'=>$id,'mode'=>'edit']);
    $action=$mode==='new'?mdURL($cfg['crud'],$params+['mode'=>'new']):$edit;
    $flash=$_SESSION['md_flash_'.$cfg['table']]??'';unset($_SESSION['md_flash_'.$cfg['table']]);
    mdHead($cfg,$cfg['title']);
    ?>
    <div class="between admin-page-title">
        <div><h1><?=$mode==='new'?'Criar':($mode==='edit'?'Editar':'Consultar')?> <?=mdH(strtolower($cfg['label']))?></h1><?php if ($row): ?><p class="muted"><?=mdH($id)?> — <?=mdH(mdValue($row[$cfg['name']]))?></p><?php endif; ?></div>
        <div class="admin-actions"><a href="<?=mdH($back)?>">Voltar à listagem</a><?php if ($row&&$mode==='view'): ?><a class="primary admin-button" href="<?=mdH($edit)?>">Editar</a><?php endif; ?></div>
    </div>
    <?php if ($error!=='') mdError($error); ?>
    <?php if ($flash!==''): ?><p class="notice success" role="status"><?=mdH($flash)?></p><?php endif; ?>
    <?php if ($mode==='new'||($row&&$mode==='edit')): ?>
        <section class="panel">
            <?php if ($mode==='edit'): ?><p class="notice warning">A alteração da classificação, prazos, natureza ou limites pode afetar a interpretação de processos e regras existentes. Não é feita atualização automática de registos relacionados.</p><?php endif; ?>
            <?php if ($cfg['table']==='descritivos'): ?><p class="notice">A natureza Descontinuado preserva o histórico e não constitui, por si só, uma dispensa legal. A exigibilidade histórica depende da matriz e da vigência confirmada.</p><?php endif; ?>
            <form method="post" action="<?=mdH($action)?>" class="admin-form-grid">
                <input type="hidden" name="csrf" value="<?=mdH($_SESSION['admin_csrf'])?>">
                <input type="hidden" name="op" value="<?=$mode==='new'?'create':'update'?>">
                <?php if ($mode==='new'): ?>
                    <div><label for="codigo">Código (manual)</label><input id="codigo" name="<?=mdH($cfg['key'])?>" type="number" min="1" max="2147483647" required value="<?=mdH($display[$cfg['key']]??'')?>"></div>
                <?php else: ?>
                    <input type="hidden" name="id" value="<?=mdH($id)?>">
                    <input type="hidden" name="selo" value="<?=mdH(mdSeal($row))?>">
                    <div><label>Código (fixo)</label><strong><?=mdH($id)?></strong></div>
                <?php endif; ?>
                <?php foreach ($cfg['fields'] as $group=>$groupFields): ?>
                    <h3 class="admin-form-section"><?=mdH($group)?></h3>
                    <?php foreach ($groupFields as $col=>$def):
                        $v=array_key_exists($col,$display)?$display[$col]:($mode==='new'?($def[4]??''):'');
                        $wide=$def[1]==='text'&&$def[2]>=100?'admin-field-wide':'';
                    ?>
                    <div class="<?=$wide?>">
                        <label for="<?=mdH($col)?>"><?=mdH($def[0])?></label>
                        <?php if (array_key_exists($col,$selectOptions)):
                            $choices=mdChoices($selectOptions[$col],$row[$col]??null);
                            $selected=(string)($v??'');
                            if (!in_array($selected,$choices,true)) $selected='';
                        ?>
                            <select id="<?=mdH($col)?>" name="<?=mdH($col)?>">
                                <option value="" <?=$selected===''?'selected':''?>>— Não definido —</option>
                                <?php foreach ($choices as $choice): ?>
                                    <option value="<?=mdH($choice)?>" <?=$selected===$choice?'selected':''?>><?=mdH(mdFieldLabel($col,$choice))?></option>
                                <?php endforeach; ?>
                            </select>
                        <?php else: ?>
                            <input id="<?=mdH($col)?>" name="<?=mdH($col)?>" value="<?=mdH($v)?>" type="text"
                                <?php if ($def[1]==='text'): ?>maxlength="<?=$def[2]?>"<?php elseif ($def[1]==='int'): ?>inputmode="numeric"<?php else: ?>inputmode="decimal"<?php endif; ?>
                                <?=$col===$cfg['name']?'required':''?>>
                        <?php endif; ?>
                    </div>
                    <?php endforeach; ?>
                <?php endforeach; ?>
                <?php if ($mode==='edit'): ?><label class="check admin-field-wide"><input type="checkbox" name="confirmar_impacto" value="1" required> Confirmo a alteração e o seu possível impacto nos registos associados.</label><?php endif; ?>
                <div class="admin-form-actions admin-field-wide"><button class="primary" type="submit">Guardar</button><a href="<?=mdH($view)?>">Cancelar</a></div>
            </form>
        </section>
    <?php elseif ($row): ?>
        <section class="panel admin-detail">
            <?php foreach ($cfg['fields'] as $group=>$groupFields): ?>
                <h3><?=mdH($group)?></h3><dl class="admin-detail-grid">
                <?php foreach ($groupFields as $col=>$def): ?><div><dt><?=mdH($def[0])?></dt><dd><?=mdH(mdFieldLabel($col,$row[$col]))?></dd></div><?php endforeach; ?>
                </dl>
            <?php endforeach; ?>
        </section>
    <?php endif; ?>
    <?php if ($row): ?>
        <section class="panel">
            <h2>Dependências</h2>
            <div class="admin-reference-grid">
                <?php foreach ($counts as $label=>$count): ?><div><strong><?=mdH($count??'—')?></strong><span><?=mdH($label)?></span></div><?php endforeach; ?>
                <div><strong><?=mdH($activeRules??'—')?></strong><span>Regras ativas (subconjunto)</span></div>
            </div>
        </section>
    <?php endif; ?>
    <?php if ($row&&$mode==='view'): ?>
        <section class="panel admin-danger-zone">
            <h2>Eliminar registo</h2>
            <?php if ($canDelete): ?>
                <p class="notice warning">Eliminação definitiva, apenas numa janela sem outras escritas e após validar dependências externas. As dependências são verificadas novamente no servidor.</p>
                <form method="post" action="<?=mdH($view)?>" class="admin-delete-form">
                    <input type="hidden" name="csrf" value="<?=mdH($_SESSION['admin_csrf'])?>">
                    <input type="hidden" name="op" value="delete"><input type="hidden" name="id" value="<?=mdH($id)?>">
                    <input type="hidden" name="selo" value="<?=mdH(mdSeal($row))?>">
                    <div><label for="confirmacao_codigo">Escreva o código <?=mdH($id)?></label><input id="confirmacao_codigo" name="confirmacao_codigo" inputmode="numeric" required></div>
                    <label class="check"><input type="checkbox" name="confirmar" value="1" required> Confirmo a eliminação definitiva e a ausência de outras operações em curso.</label>
                    <button class="admin-button-danger" type="submit">Eliminar</button>
                </form>
            <?php elseif (mdDiscontinued($cfg,$row)): ?><p class="muted">Descritivo descontinuado: conservado para consulta histórica.</p>
            <?php else: ?><p class="muted">Eliminação bloqueada: código protegido, dependências existentes ou verificação incompleta.</p><?php endif; ?>
        </section>
    <?php endif; mdFoot();
}
