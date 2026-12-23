<?php
declare(strict_types=1);
require __DIR__.'/../dados/controloDocumental.php';
function eq($a,$b,string $label): void {
    if ($a !== $b) throw new RuntimeException($label.': '.var_export($a,true).' != '.var_export($b,true));
    echo "OK: $label\n";
}
$p=['proced_cod_real'=>18,'proces_proced_cod'=>18,'proced_contrato'=>'Aquisição de Serviços',
    'proces_contrato'=>'Aquisição de Serviços','proced_regime'=>'Geral','proced_escolha'=>'Ajuste Direto',
    'proced_estado'=>'Activo','proces_estado'=>208];
$d=[['descr_cod'=>17,'descr_nome'=>'Contrato','descr_ctrl_natureza'=>2,'descr_ctrl_fase'=>'CTR','descr_ctrl_ordem'=>20]];
$m=[['historico_key'=>10,'historico_descr_cod'=>17,'historico_pendente'=>0]];
$r=['cdr_chave'=>'V2_TEST','cdr_versao'=>'2.0','cdr_descr_cod'=>17,'cdr_proced_cod'=>18,'cdr_contrato'=>'Aquisição de Serviços',
    'cdr_regime'=>'Geral','cdr_proced_escolha'=>'Ajuste Direto','cdr_ativo'=>0,'cdr_resultado'=>1,
    'cdr_prioridade'=>20,'cdr_condicao'=>'CONFIRMADA','cdr_momento'=>'CELEBRACAO','cdr_documento'=>1,'cdr_origem'=>'LEGAL'];
$f=['condicoes'=>['V2_TEST'=>true],'marcos'=>['CELEBRACAO'=>true]];
$run=static fn($p,$r,$m=[],$docs=[],$ok=true,$exc=[],$factos=[])=>ControloDocumental::avaliar($p,$d,$m,$r,$docs,$ok,$exc,$factos);
$estado=static fn($v)=>$v['itens'][0]['estado'];
eq($estado($run($p,[$r])),'avaliar','Inativa não gera falta');
eq($estado($run($p,[$r],$m,[10=>1])),'concluido','Documento associado conclui');
eq($estado($run($p,[$r],$m,[99=>1])),'avaliar','Documento não associado não conclui');
eq($estado($run($p,[$r],$m,[],false)),'avaliar','Falha de consulta não gera falta');
$pend=$m;$pend[0]['historico_pendente']=1;
eq($estado($run($p,[$r],$pend,[10=>1])),'pendente','Pendência prevalece');
$a=array_replace($r,['cdr_ativo'=>1]);
eq($estado($run($p,[$a])),'avaliar','Regra ativa sem condição conhecida');
eq($estado($run($p,[$a],[],[],true,[],$f)),'falta','Regra exigível confirmada sem documento');
eq($estado($run($p,[$a],$m,[],false,[],$f)),'avaliar','Consulta falhada suprime falta');
eq($estado($run($p,[$a],[],[],true,[],array_replace($f,['marcos'=>['CELEBRACAO'=>false]]))),'futuro','Marco não atingido');
eq($estado($run($p,[array_replace($a,['cdr_documento'=>null])],[],[],true,[],$f)),'avaliar','Forma de evidência não definida');
eq($estado($run($p,[array_replace($a,['cdr_resultado'=>0])],[],[],true,[],$f)),'na','Dispensa confirmada');
$alta=array_replace($a,['cdr_chave'=>'V2_ALTA','cdr_prioridade'=>100,'cdr_resultado'=>0]);
eq($estado($run($p,[$a,$alta],[],[],true,[],$f)),'avaliar','Prioridade superior desconhecida bloqueia');
$f2=array_replace($f,['condicoes'=>['V2_TEST'=>true,'V2_ALTA'=>true]]);
eq($estado($run($p,[$a,$alta],[],[],true,[],$f2)),'na','Prioridade superior confirmada');
eq($estado($run($p,[$a,array_replace($alta,['cdr_prioridade'=>20])],[],[],true,[],$f2)),'avaliar','Conflito à mesma prioridade');
eq($estado($run(array_replace($p,['proces_contrato'=>'Empreitada']),[$a],[],[],true,[],$f)),'avaliar','Divergência de contrato');
eq($estado($run(array_replace($p,['proces_estado'=>221]),[$a],[],[],true,[],$f)),'avaliar','Estado final especial');
eq($estado($run($p,[$a],[],[],true,[['cde_ativo'=>1,'cde_descr_cod'=>17,'cde_resultado'=>0]],$f)),'avaliar','Exceção não aprovada não dispensa nem sinaliza falta');
$lim=array_replace($a,['cdr_resultado'=>0,'cdr_valor_max'=>'30000.00','cdr_vigencia_de'=>'2026-10-01']);
eq($estado($run($p,[$lim],[],[],true,[],$f)),'avaliar','Preço e data desconhecidos');
eq($estado($run($p,[$lim],[],[],true,[],array_replace($f,['preco_contratual_confirmado'=>'30000.00','data_regime_confirmada'=>'2026-12-01']))),'na','Limite inclusivo e data jurídica confirmados');
eq($estado($run($p,[$lim],[],[],true,[],array_replace($f,['preco_contratual_confirmado'=>'30000.01','data_regime_confirmada'=>'2026-12-01']))),'avaliar','Acima do limite não gera obrigação automática');
echo "20 casos de teste concluídos.\n";
