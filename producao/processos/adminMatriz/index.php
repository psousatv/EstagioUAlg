<?php
declare(strict_types=1);
// Autenticação própria, separada do MySQL. Não depende da política HTTP Basic.
ini_set('display_errors', '0');
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
if (!in_array(strtolower((string)($_SERVER['HTTPS'] ?? '')), ['on','1'], true)) {
    http_response_code(403);
    exit('Acesso reservado. Utilize a ligação HTTPS.');
}

const MATRIZ_USER = 'psousa';
const MATRIZ_CRED = '/etc/apache2/compras-matriz-admin.htpasswd';
const MATRIZ_LIMIT = '/var/lib/compras-matriz-admin/limite.json';
const MATRIZ_IDLE = 900;
const MATRIZ_ABSOLUTE = 28800;
const MATRIZ_WINDOW = 900;
const MATRIZ_MAX_TRIES = 5;

function authUnavailable(): void {
    http_response_code(503);
    exit('Autenticação indisponível. Contacte o administrador.');
}
function authHash(): string {
    // Ler exclusivamente o hash bcrypt já criado por htpasswd -B.
    $raw = @file_get_contents(MATRIZ_CRED, false, null, 0, 4097);
    if ($raw === false || strlen($raw) > 4096) {
        error_log('[Matriz auth] Ficheiro de credenciais inacessível.');
        authUnavailable();
    }
    $hashes = [];
    foreach (preg_split('/\r?\n/', $raw) as $line) {
        if (strpos($line, MATRIZ_USER . ':') === 0) {
            $hashes[] = substr($line, strlen(MATRIZ_USER) + 1);
        }
    }
    if (count($hashes) !== 1 || !preg_match('~^\$2[aby]\$(?:0[4-9]|1[0-6])\$[./A-Za-z0-9]{53}$~D', $hashes[0])) {
        error_log('[Matriz auth] Credencial bcrypt inexistente ou inválida.');
        authUnavailable();
    }
    return $hashes[0];
}
function authPersist($fp, array $state): void {
    $data = json_encode($state, JSON_THROW_ON_ERROR);
    if (!rewind($fp) || !ftruncate($fp, 0) || fwrite($fp, $data) !== strlen($data) || !fflush($fp)) {
        throw new RuntimeException('Estado de tentativas indisponível.');
    }
}
// Contador único, persistente e partilhado entre sessões/IPs. Bloqueio exclusivo
// durante a verificação evita tentativas paralelas. Nunca é reiniciado pelo browser.
function authAttempt(string $username, string $password, string $hash): array {
    $fp = @fopen(MATRIZ_LIMIT, 'r+');
    if ($fp === false) throw new RuntimeException('Ficheiro de tentativas inacessível.');
    try {
        if (!flock($fp, LOCK_EX)) throw new RuntimeException('Bloqueio indisponível.');
        $raw = stream_get_contents($fp, 1024);
        $state = json_decode($raw === false ? '' : $raw, true, 8, JSON_THROW_ON_ERROR);
        if (!is_array($state) || !isset($state['start'], $state['count']) ||
            !is_int($state['start']) || !is_int($state['count']) ||
            $state['start'] < 0 || $state['count'] < 0 || $state['count'] > MATRIZ_MAX_TRIES) {
            throw new RuntimeException('Estado de tentativas inválido.');
        }
        $now = time();
        if ($state['start'] > $now) throw new RuntimeException('Relógio inconsistente.');
        if ($now - $state['start'] >= MATRIZ_WINDOW) $state = ['start'=>$now, 'count'=>0];
        if ($state['count'] >= MATRIZ_MAX_TRIES) {
            return [false, max(1, MATRIZ_WINDOW - ($now - $state['start']))];
        }
        // Registar antes de verificar; falha de escrita impede a autenticação.
        $state['count']++;
        authPersist($fp, $state);
        $validInput = strlen($password) >= 1 && strlen($password) <= 72 && strpos($password, "\0") === false;
        $matches = password_verify($validInput ? $password : 'entrada-invalida', $hash);
        if ($validInput && $matches && hash_equals(MATRIZ_USER, $username)) {
            authPersist($fp, ['start'=>$now, 'count'=>0]);
            return [true, 0];
        }
        return [false, $state['count'] >= MATRIZ_MAX_TRIES ? max(1, MATRIZ_WINDOW - ($now - $state['start'])) : 0];
    } finally {
        fclose($fp);
    }
}
function authEscape(string $s): string {
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
function authLoginForm(string $message = '', int $status = 200): void {
    http_response_code($status);
    ?>
<!doctype html>
<html lang="pt-PT">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Autenticação · Compras</title><link rel="stylesheet" href="matriz.css"></head>
<body>
<header><div>Compras <span> / Parametrização documental</span></div></header>
<main class="login-main">
<section class="panel login-panel">
<h1>Administração da matriz</h1>
<p class="muted">Introduza as credenciais de administração.</p>
<?php if ($message !== ''): ?><p class="notice danger" role="alert"><?=authEscape($message)?></p><?php endif; ?>
<form method="post" action="index.php" class="login-form">
<input type="hidden" name="auth_action" value="login">
<input type="hidden" name="csrf" value="<?=authEscape($_SESSION['matriz_csrf'])?>">
<div><label for="username">Utilizador</label><input id="username" name="username" type="text" autocomplete="username" maxlength="64" required></div>
<div><label for="password">Palavra-passe</label><input id="password" name="password" type="password" autocomplete="current-password" maxlength="72" required></div>
<button type="submit" class="primary">Iniciar sessão</button>
</form>
</section>
</main></body></html>
<?php
    exit;
}
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!in_array($method, ['GET','POST'], true)) {
    header('Allow: GET, POST');
    http_response_code(405);
    exit('Método inválido.');
}
session_name('COMPRAS_MATRIZ_ADMIN_V11');
if (!session_start([
    'use_strict_mode'=>1, 'use_only_cookies'=>1, 'use_trans_sid'=>0,
    'cookie_lifetime'=>0, 'cookie_secure'=>true, 'cookie_httponly'=>true, 'cookie_samesite'=>'Strict',
    'cookie_path'=>'/compras/producao/processos/adminMatriz/'
])) authUnavailable();
$hash = authHash();
$fingerprint = hash('sha256', $hash);
$now = time();
$auth = $_SESSION['matriz_auth'] ?? null;
$authenticated = is_array($auth) &&
    ($auth['user'] ?? null) === MATRIZ_USER &&
    is_string($auth['fingerprint'] ?? null) &&
    hash_equals($fingerprint, $auth['fingerprint']) &&
    is_int($auth['since'] ?? null) && is_int($auth['last'] ?? null) &&
    $auth['since'] <= $auth['last'] && $auth['last'] <= $now &&
    $now - $auth['since'] < MATRIZ_ABSOLUTE &&
    $now - $auth['last'] < MATRIZ_IDLE;
$expired = !$authenticated && $auth !== null;
if ($expired) {
    $_SESSION = [];
    if (!session_regenerate_id(true)) authUnavailable();
}
if (!isset($_SESSION['matriz_csrf']) || !is_string($_SESSION['matriz_csrf'])) {
    $_SESSION['matriz_csrf'] = bin2hex(random_bytes(32));
}
$action = $_POST['auth_action'] ?? null;
if ($method === 'POST' && ($action !== null || !$authenticated)) {
    $csrf = $_POST['csrf'] ?? null;
    if (!is_string($csrf) || !hash_equals($_SESSION['matriz_csrf'], $csrf)) {
        http_response_code(403);
        exit('Pedido não autorizado. Reabra a página.');
    }
    if ($action === 'logout' && $authenticated) {
        $_SESSION = [];
        if (!session_regenerate_id(true)) authUnavailable();
        header('Location: index.php', true, 303);
        exit;
    }
    if ($action !== 'login' || $authenticated) {
        http_response_code(403);
        exit('Pedido não autorizado. Reabra a página.');
    }
    $username = $_POST['username'] ?? '';
    $password = $_POST['password'] ?? '';
    try {
        [$success,$retry] = authAttempt(is_string($username)?$username:'', is_string($password)?$password:'', $hash);
    } catch (Throwable $e) {
        error_log('[Matriz auth] Contador de tentativas indisponível.');
        authUnavailable();
    }
    if (!$success) {
        error_log('[Matriz auth] Tentativa de autenticação recusada.');
        if ($retry > 0) {
            header('Retry-After: ' . $retry);
            authLoginForm('Demasiadas tentativas. Aguarde e volte a tentar.', 429);
        }
        authLoginForm('Credenciais inválidas.', 403);
    }
    // A sessão antiga não recebe a identidade autenticada.
    $_SESSION = [];
    if (!session_regenerate_id(true)) authUnavailable();
    $_SESSION['matriz_auth'] = ['user'=>MATRIZ_USER,'fingerprint'=>$fingerprint,'since'=>$now,'last'=>$now];
    $_SESSION['matriz_csrf'] = bin2hex(random_bytes(32));
    error_log('[Matriz auth] Sessão iniciada para ' . MATRIZ_USER . '.');
    header('Location: index.php', true, 303);
    exit;
}
if (!$authenticated) {
    authLoginForm($expired ? 'A sessão terminou. Volte a autenticar-se.' : '');
}
$_SESSION['matriz_auth']['last'] = $now;
// A partir daqui, e só aqui, o editor tem autorização para aceder a MySQL.

function h($v): string {
    return htmlspecialchars((string)($v ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
function escalar(array $src, string $k, string $default = ''): string {
    $v=$src[$k] ?? $default;
    if (!is_string($v) && !is_int($v)) throw new InvalidArgumentException('Parâmetro inválido.');
    return trim((string)$v);
}
function tamanho(string $v,int $max,string $label,bool $obrigatorio=false): string {
    if (!preg_match('//u',$v)) throw new InvalidArgumentException($label.': codificação inválida.');
    // MySQL mede os VARCHAR por caracteres, não por bytes.
    $n=preg_match_all('/./us',$v);
    if ($n===false || $n>$max || ($obrigatorio && $v==='')) throw new InvalidArgumentException($label.': preencher corretamente (máximo '.$max.').');
    return $v;
}
function escolha(string $v,array $opts,string $label): string {
    if (!in_array($v,$opts,true)) throw new InvalidArgumentException($label.': valor inválido.');
    return $v;
}
function decimal(string $v): ?string {
    if ($v==='') return null;
    $v=str_replace(',','.',$v);
    if(!preg_match('/^\d{1,13}(?:\.\d{1,2})?$/D',$v)) throw new InvalidArgumentException('Valor contratual inválido; usar euros sem separador de milhares.');
    [$a,$b]=array_pad(explode('.',$v,2),2,'');
    return (ltrim($a,'0') ?: '0').'.'.str_pad($b,2,'0');
}
function centimos(?string $v): ?int {
    return $v===null ? null : (int)str_replace('.','',$v);
}
function dataISO(string $v): ?string {
    if ($v==='') return null;
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D',$v,$m) || !checkdate((int)$m[2],(int)$m[3],(int)$m[1])) throw new InvalidArgumentException('Data inválida.');
    return $v;
}
function url(array $q): string {return 'index.php?'.http_build_query($q,'','&',PHP_QUERY_RFC3986);}
function selo(array $r): string {
    // O hash não dá autoridade: apenas deteta edições concorrentes.
    ksort($r);
    return hash('sha256',json_encode($r,JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
}
function regra(PDO $db,int $id,bool $lock=false): ?array {
    $s=$db->prepare("SELECT * FROM controlo_documental_regras WHERE cdr_id=? AND cdr_versao='2.0'".($lock?' FOR UPDATE':''));
    $s->execute([$id]); return $s->fetch(PDO::FETCH_ASSOC) ?: null;
}
function opcoes(PDO $db,string $sql): array {return $db->query($sql)->fetchAll(PDO::FETCH_ASSOC);}
function unico(PDO $db,string $campo): array {
    // Identificadores só de whitelist fixa.
    if (!in_array($campo,['cdr_condicao','cdr_momento'],true)) throw new LogicException('Campo inválido.');
    $sql="SELECT DISTINCT $campo FROM controlo_documental_regras WHERE cdr_versao='2.0' AND $campo IS NOT NULL AND $campo<>'' ORDER BY $campo";
    return array_map('strval',$db->query($sql)->fetchAll(PDO::FETCH_COLUMN));
}
function selectField(string $name,array $opts,$selected): void {
    echo '<select name="'.h($name).'" id="'.h($name).'">';
    foreach($opts as $v=>$label) echo '<option value="'.h($v).'"'.((string)$v===(string)$selected?' selected':'').'>'.h($label).'</option>';
    echo '</select>';
}
function inputField(string $name,$value,string $type='text',int $max=0): void {
    echo '<input id="'.h($name).'" name="'.h($name).'" type="'.h($type).'" value="'.h($value).'"'.($max?' maxlength="'.$max.'"':'').'>';
}
function validar(array $post,array $r,array $condicoes,array $momentos,array $estados): array {
    $v=[];
    $v['cdr_ativo']=(int)escolha(escalar($post,'cdr_ativo'),['0','1'],'Estado');
    $v['cdr_resultado']=(int)escolha(escalar($post,'cdr_resultado'),['0','1','2'],'Resultado');
    $v['cdr_origem']=escolha(escalar($post,'cdr_origem'),['LEGAL','INTERNA','CONTRATUAL','PROGRAMA','POR_VALIDAR'],'Natureza');
    $doc=escolha(escalar($post,'cdr_documento'),['','0','1'],'Evidência');
    $v['cdr_documento']=$doc===''?null:(int)$doc;
    $estado=escolha(escalar($post,'cdr_estado_exigivel'),array_map('strval',array_keys($estados)),'Estado exigível');
    $v['cdr_estado_exigivel']=$estado===''?null:(int)$estado;
    $pri=escalar($post,'cdr_prioridade');
    if(!ctype_digit($pri) || strlen($pri)>5 || (int)$pri>65535) throw new InvalidArgumentException('Prioridade inválida (0–65535).');
    $v['cdr_prioridade']=(int)$pri;
    $v['cdr_valor_min']=decimal(escalar($post,'cdr_valor_min'));
    $v['cdr_valor_max']=decimal(escalar($post,'cdr_valor_max'));
    if($v['cdr_valor_min']!==null && $v['cdr_valor_max']!==null && centimos($v['cdr_valor_min'])>centimos($v['cdr_valor_max'])) throw new InvalidArgumentException('O valor mínimo não pode exceder o máximo.');
    $v['cdr_vigencia_de']=dataISO(escalar($post,'cdr_vigencia_de'));
    $v['cdr_vigencia_ate']=dataISO(escalar($post,'cdr_vigencia_ate'));
    if($v['cdr_vigencia_de']!==null && $v['cdr_vigencia_ate']!==null && $v['cdr_vigencia_de']>$v['cdr_vigencia_ate']) throw new InvalidArgumentException('A data inicial não pode exceder a final.');
    // Não permitir eliminar condições para contornar avaliação. Os identificadores
    // existentes são declarativos; alteração exige decisão humana, não execução.
    $v['cdr_condicao']=escolha(escalar($post,'cdr_condicao'),$condicoes,'Condição');
    $v['cdr_momento']=escolha(escalar($post,'cdr_momento'),$momentos,'Momento');
    $v['cdr_fundamento']=tamanho(escalar($post,'cdr_fundamento'),255,'Fundamento',true);
    $v['cdr_nota']=tamanho(escalar($post,'cdr_nota'),8000,'Observações');
    // URL só texto; não utilizada como destino ou fetch. Limite do esquema.
    $v['cdr_fonte_url']=tamanho(escalar($post,'cdr_fonte_url'),512,'Fonte');
    if ($v['cdr_fonte_url']!=='' && (!filter_var($v['cdr_fonte_url'],FILTER_VALIDATE_URL) || parse_url($v['cdr_fonte_url'],PHP_URL_SCHEME)!=='https')) throw new InvalidArgumentException('Fonte: introduzir um URL HTTPS válido ou deixar vazio.');
    if ($v['cdr_ativo']===1) {
        if (escalar($post,'confirmar_ativa')!=='1') throw new InvalidArgumentException('Confirme expressamente a gravação de uma regra ativa.');
        if ($v['cdr_origem']==='POR_VALIDAR') throw new InvalidArgumentException('Uma regra por validar não pode ser ativada neste módulo.');
        if ($v['cdr_resultado']===1 && $v['cdr_documento']===null) throw new InvalidArgumentException('Defina a evidência antes de ativar uma obrigação.');
    }
    return $v;
}

$origens=[''=>'Todas','LEGAL'=>'Legal','INTERNA'=>'Interna','CONTRATUAL'=>'Contratual','PROGRAMA'=>'Financiamento','POR_VALIDAR'=>'Por validar'];
$resultados=[''=>'Todos','0'=>'Dispensa','1'=>'Obrigação','2'=>'Condicional'];
$estados=[''=>'Não definido','200'=>'Aguardar','201'=>'Registado','202'=>'Em preparação','203'=>'Consultas','205'=>'Concurso','206'=>'Adjudicado','208'=>'Em curso','215'=>'Em garantia','219'=>'Finalizado','220'=>'Encerrada'];
$erro='';$mensagem='';$mensagemSemAuditoria=false;$selected=null;$descrNome='';$auditoria=[];$historicoOK=true;
try {
    require __DIR__.'/../../../global/config/mysqlConnect.php';
    if (!isset($mysqlConn) || !$mysqlConn instanceof PDO) throw new RuntimeException('Ligação MySQL indisponível.');
    $mysqlConn->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
    $mysqlConn->setAttribute(PDO::ATTR_EMULATE_PREPARES,false);
    $procRows=opcoes($mysqlConn,'SELECT proced_cod,proced_contrato,proced_regime,proced_escolha FROM procedimento ORDER BY proced_cod');
    $proceds=[''=>'Todos os procedimentos','transversal'=>'Regras transversais'];
    foreach($procRows as $p)$proceds[(string)$p['proced_cod']]=$p['proced_cod'].' — '.$p['proced_contrato'].' · '.$p['proced_regime'].' · '.$p['proced_escolha'];
    $fases=[''=>'Todas'];
    foreach(opcoes($mysqlConn,"SELECT DISTINCT descr_ctrl_fase FROM descritivos WHERE descr_ctrl_fase IS NOT NULL AND descr_ctrl_fase<>'' ORDER BY descr_ctrl_fase") as $z) $fases[$z['descr_ctrl_fase']]=$z['descr_ctrl_fase'];
    $conds=unico($mysqlConn,'cdr_condicao');$moms=unico($mysqlConn,'cdr_momento');
    $get=static function(string $k,string $default,array $op):string { $v=escalar($_GET,$k,$default);return array_key_exists($v,$op)?$v:$default; };
    $filtro=[
        'proc'=>$get('proc',array_key_exists('28',$proceds)?'28':'',$proceds),
        'fase'=>$get('fase','',$fases),
        'origem'=>$get('origem','',$origens),
        'ativo'=>$get('ativo','',[''=>'Todas','0'=>'Inativas','1'=>'Ativas']),
        'res'=>$get('res','',$resultados),
        'q'=>tamanho(escalar($_GET,'q'),100,'Pesquisa'),
    ];
    $pagina=max(1,min(1000,(int)escalar($_GET,'pag','1')));
    $id=(int)($_GET['edit'] ?? 0);
    $method=$_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (!in_array($method,['GET','POST'],true)) {http_response_code(405);exit('Método inválido.');}
    if ($method==='POST') {
        if (!hash_equals($_SESSION['matriz_csrf'],escalar($_POST,'csrf'))) {http_response_code(403);exit('Pedido não autorizado. Reabra a página.');}
        $id=(int)escalar($_POST,'id');
        if($id<1)throw new InvalidArgumentException('Regra inválida.');
        try {
            $mysqlConn->beginTransaction();
            $r=regra($mysqlConn,$id,true);
            if(!$r)throw new InvalidArgumentException('Regra v2.0 não encontrada.');
            if(!hash_equals(selo($r),escalar($_POST,'versao_linha')))throw new InvalidArgumentException('A regra foi alterada entretanto. Consulte os valores atuais e tente novamente.');
            $v=validar($_POST,$r,$conds,$moms,$estados);
            // Gravar sem auditoria exige escolha explícita; o modo por omissão continua auditado.
            $modo=escolha(escalar($_POST,'modo_gravacao','com_auditoria'),['com_auditoria','sem_auditoria'],'Modo de gravação');
            $comAuditoria=$modo==='com_auditoria';
            $motivo=$comAuditoria?tamanho(escalar($_POST,'motivo_edicao'),500,'Motivo da alteração',true):'';
            $antes=[];$depois=[];$set=[];$params=[];
            foreach($v as $k=>$val) {
                // Campos vêm de validar(), não do browser: a chave/código/procedimento
                // e a versão não se alteram.
                $antes[$k]=$r[$k];$depois[$k]=$val;$set[]="$k=?";$params[]=$val;
            }
            $params[]=$id;
            $s=$mysqlConn->prepare('UPDATE controlo_documental_regras SET '.implode(', ',$set)." WHERE cdr_id=? AND cdr_versao='2.0'");
            $s->execute($params);
            if ($comAuditoria) {
                $s=$mysqlConn->prepare('INSERT INTO controlo_documental_regras_auditoria (cdra_regra_id,cdra_chave,cdra_utilizador,cdra_motivo,cdra_antes,cdra_depois) VALUES (?,?,?,?,?,?)');
                $s->execute([$id,$r['cdr_chave'],MATRIZ_USER,$motivo,json_encode($antes,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),json_encode($depois,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)]);
            }
            $mysqlConn->commit();
            if ($comAuditoria) {
                $_SESSION['matriz_flash']='Regra atualizada e alteração registada na auditoria.';
                $_SESSION['matriz_flash_sem_auditoria']=false;
            } else {
                // Informação operacional apenas, sem conteúdo da regra ou motivo.
                // Não é um histórico de valores e não permite reconstruir a auditoria.
                error_log('[Matriz admin] Gravação sem auditoria: regra ID '.$id.'; utilizador '.MATRIZ_USER.'.');
                $_SESSION['matriz_flash']='Regra atualizada sem auditoria. Os valores anteriores não ficaram registados no histórico de alterações.';
                $_SESSION['matriz_flash_sem_auditoria']=true;
            }
            header('Location: '.url($filtro+['pag'=>$pagina,'edit'=>$id]),true,303);
            exit;
        } catch(Throwable $e) {
            if($mysqlConn->inTransaction())$mysqlConn->rollBack();
            if($e instanceof InvalidArgumentException)$erro=$e->getMessage();
            else {error_log('[Matriz admin] '.$e->getMessage());$erro='Não foi possível gravar. Confirme o estado atual da regra. Verifique a ligação, as permissões e, se escolheu gravar com auditoria, a tabela de auditoria. Não é feita uma nova gravação automática sem auditoria.';}
        }
    }
    $mensagem=(string)($_SESSION['matriz_flash'] ?? '');
    $mensagemSemAuditoria=($_SESSION['matriz_flash_sem_auditoria'] ?? false)===true;
    unset($_SESSION['matriz_flash'],$_SESSION['matriz_flash_sem_auditoria']);
    if($id>0) {
        $selected=regra($mysqlConn,$id);
        if(!$selected)$erro='Regra v2.0 não encontrada.';
        else {
            // Consulta separada: o nome não altera o selo de concorrência da regra.
            $sNome=$mysqlConn->prepare('SELECT descr_nome FROM descritivos WHERE descr_cod=?');
            $sNome->execute([$selected['cdr_descr_cod']]);
            $nome=$sNome->fetchColumn();
            $descrNome=$nome===false?'':trim((string)$nome);
            try {
                $s=$mysqlConn->prepare('SELECT cdra_utilizador,cdra_motivo,cdra_data,cdra_antes,cdra_depois FROM controlo_documental_regras_auditoria WHERE cdra_regra_id=? ORDER BY cdra_id DESC LIMIT 10');
                $s->execute([$id]);$auditoria=$s->fetchAll(PDO::FETCH_ASSOC);
            } catch(Throwable $e) {$historicoOK=false;error_log('[Matriz admin auditoria] '.$e->getMessage());}
        }
    }
    $w=["r.cdr_versao='2.0'"];$args=[];
    if($filtro['proc']==='transversal')$w[]='r.cdr_proced_cod IS NULL';
    elseif($filtro['proc']!==''){$w[]='r.cdr_proced_cod=?';$args[]=(int)$filtro['proc'];}
    foreach(['fase'=>'d.descr_ctrl_fase','origem'=>'r.cdr_origem','ativo'=>'r.cdr_ativo','res'=>'r.cdr_resultado'] as $k=>$col){
        if($filtro[$k]!==''){$w[]="$col=?";$args[]=$filtro[$k];}
    }
    if($filtro['q']!==''){
        $w[]='(r.cdr_chave LIKE ? OR d.descr_nome LIKE ? OR r.cdr_fundamento LIKE ?)';
        $like='%'.$filtro['q'].'%';array_push($args,$like,$like,$like);
    }
    $from=' FROM controlo_documental_regras r LEFT JOIN descritivos d ON d.descr_cod=r.cdr_descr_cod WHERE '.implode(' AND ',$w);
    $s=$mysqlConn->prepare('SELECT COUNT(*) AS n, COALESCE(SUM(r.cdr_ativo=1),0) AS ativas'.$from);$s->execute($args);$tot=$s->fetch(PDO::FETCH_ASSOC);
    $maxPag=max(1,(int)ceil((int)$tot['n']/50));$pagina=min($maxPag,$pagina);$offset=($pagina-1)*50;
    $s=$mysqlConn->prepare('SELECT r.*,d.descr_nome,d.descr_ctrl_fase,d.descr_ctrl_ordem'.$from.' ORDER BY d.descr_ctrl_fase,d.descr_ctrl_ordem,r.cdr_descr_cod,r.cdr_proced_cod,r.cdr_prioridade DESC,r.cdr_chave LIMIT 50 OFFSET '.$offset);
    $s->execute($args);$linhas=$s->fetchAll(PDO::FETCH_ASSOC);
} catch(Throwable $e) {
    error_log('[Matriz admin] '.$e->getMessage());
    http_response_code(500);
    exit('Parametrização indisponível. Confirme a ligação, o esquema v2.0 e as permissões no servidor.');
}
?>
<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Parametrização documental · Compras</title>
<link rel="stylesheet" href="matriz.css">
</head>
<body>
<header><div>Compras <span> / Parametrização documental</span></div><div class="user-area"><span class="user">Paulo Sousa</span><form method="post" action="index.php" class="logout-form"><input type="hidden" name="auth_action" value="logout"><input type="hidden" name="csrf" value="<?=h($_SESSION['matriz_csrf'])?>"><button type="submit" class="logout">Terminar sessão</button></form></div></header>
<main>
<h1>Matriz de controlo documental</h1>
<p class="muted">Versão 2.0 · As 91 regras originais permanecem fora deste editor.</p>
<?php if($erro): ?><p class="notice danger" role="alert"><?=h($erro)?></p><?php endif; ?>
<?php if($mensagem): ?><p class="notice <?=$mensagemSemAuditoria?'warning':'success'?>" role="status"><?=h($mensagem)?></p><?php endif; ?>
<?php if($selected): ?>
<section class="panel editor" id="editor">
<div class="between"><div><h2>Editar regra</h2><p class="muted"><?=h($selected['cdr_chave'])?> · <?=h($selected['cdr_contrato'] ?: 'Transversal')?> · Descritivo <?=h($selected['cdr_descr_cod'])?><?= $descrNome!==''?' — '.h($descrNome):'' ?></p></div><a href="<?=h(url($filtro+['pag'=>$pagina]))?>">Fechar edição</a></div>
<p class="notice">A ativação não confirma automaticamente os factos jurídicos no motor. O campo de condição continua a depender de validação no servidor. Alterar apenas regras efetivamente revistas.</p>
<?php if(!$historicoOK): ?><p class="notice warning">Tabela de auditoria indisponível. Pode guardar sem auditoria; os valores anteriores não serão registados.</p><?php else: ?><p class="notice">Pode guardar com ou sem auditoria. As gravações sem auditoria não integram o histórico de alterações.</p><?php endif; ?>
<form method="post" action="<?=h(url($filtro+['pag'=>$pagina,'edit'=>$id]))?>">
<input type="hidden" name="csrf" value="<?=h($_SESSION['matriz_csrf'])?>">
<input type="hidden" name="id" value="<?=h($id)?>">
<input type="hidden" name="versao_linha" value="<?=h(selo($selected))?>">
<div class="editgrid">
<div><label for="cdr_ativo">Ativação</label><?php selectField('cdr_ativo',['0'=>'Inativa','1'=>'Ativa'],$selected['cdr_ativo']);?></div>
<div><label for="cdr_resultado">Exigibilidade</label><?php selectField('cdr_resultado',['0'=>'Dispensa','1'=>'Obrigação','2'=>'Condicional'],$selected['cdr_resultado']);?></div>
<div><label for="cdr_origem">Natureza</label><?php selectField('cdr_origem',array_diff_key($origens,[''=>true]),$selected['cdr_origem']);?></div>
<div><label for="cdr_documento">Evidência</label><?php selectField('cdr_documento',[''=>'Por definir','0'=>'Equivalente confirmada','1'=>'Documento associado'],$selected['cdr_documento']);?></div>
<div><label for="cdr_estado_exigivel">Estado exigível</label><?php selectField('cdr_estado_exigivel',$estados,$selected['cdr_estado_exigivel']);?></div>
<div><label for="cdr_prioridade">Prioridade</label><?php inputField('cdr_prioridade',$selected['cdr_prioridade'],'number');?></div>
<div><label for="cdr_valor_min">Preço mínimo (€)</label><?php inputField('cdr_valor_min',$selected['cdr_valor_min'],'text',16);?></div>
<div><label for="cdr_valor_max">Preço máximo (€)</label><?php inputField('cdr_valor_max',$selected['cdr_valor_max'],'text',16);?></div>
<div><label for="cdr_vigencia_de">Vigência inicial</label><?php inputField('cdr_vigencia_de',$selected['cdr_vigencia_de'],'date');?></div>
<div><label for="cdr_vigencia_ate">Vigência final</label><?php inputField('cdr_vigencia_ate',$selected['cdr_vigencia_ate'],'date');?></div>
<div class="wide"><label for="cdr_condicao">Condição declarativa</label><?php selectField('cdr_condicao',array_combine($conds,$conds),$selected['cdr_condicao']);?></div>
<div class="wide"><label for="cdr_momento">Momento</label><?php selectField('cdr_momento',array_combine($moms,$moms),$selected['cdr_momento']);?></div>
<div class="wide"><label for="cdr_fundamento">Fundamento</label><?php inputField('cdr_fundamento',$selected['cdr_fundamento'],'text',255);?></div>
<div class="wide"><label for="cdr_fonte_url">Fonte oficial (URL HTTPS)</label><?php inputField('cdr_fonte_url',$selected['cdr_fonte_url'],'url',512);?></div>
<div class="full"><label for="cdr_nota">Observações da regra</label><textarea id="cdr_nota" name="cdr_nota" rows="3" maxlength="8000"><?=h($selected['cdr_nota'])?></textarea></div>
<?php if($historicoOK): ?><div class="full"><label for="motivo_edicao">Motivo da alteração (obrigatório apenas ao guardar com auditoria)</label><textarea id="motivo_edicao" name="motivo_edicao" maxlength="500" rows="2"></textarea></div><?php endif; ?>
</div>
<label class="check"><input type="checkbox" name="confirmar_ativa" value="1"> Confirmo a gravação caso a regra esteja ativa. A ativação não substitui a validação legal, contratual ou interna.</label>
<?php if($historicoOK): ?><button class="primary" type="submit" name="modo_gravacao" value="com_auditoria">Guardar com auditoria</button><?php endif; ?>
<button class="<?=$historicoOK?'secondary':'primary'?>" type="submit" name="modo_gravacao" value="sem_auditoria">Guardar sem auditoria</button>
<a class="cancel" href="<?=h(url($filtro+['pag'=>$pagina]))?>">Cancelar</a>
</form>
<details class="audit"><summary>Histórico de alterações auditadas (<?= $historicoOK?count($auditoria):'indisponível' ?>)</summary>
<p class="muted">Inclui apenas alterações gravadas com auditoria; não representa necessariamente todo o histórico da regra.</p>
<?php if(!$historicoOK):?><p class="muted">Não foi possível consultar a tabela de auditoria.</p><?php elseif(!$auditoria):?><p class="muted">Sem alterações registadas nesta tabela.</p><?php endif;?>
<?php foreach($auditoria as $a):?>
<div class="audititem"><strong><?=h($a['cdra_data'])?> · <?=h($a['cdra_utilizador'])?></strong><p><?=h($a['cdra_motivo'])?></p>
<?php $aa=json_decode($a['cdra_antes'],true)?:[];$bb=json_decode($a['cdra_depois'],true)?:[];foreach($bb as $k=>$val):if((string)($aa[$k]??'')===(string)($val??''))continue;?>
<div><code><?=h($k)?></code>: <?=h($aa[$k]??'—')?> → <?=h($val??'—')?></div>
<?php endforeach;?></div>
<?php endforeach;?>
</details>
</section>
<?php endif;?>
<section class="panel">
<form method="get" class="filters">
<div class="full"><label for="proc">Procedimento</label><?php selectField('proc',$proceds,$filtro['proc']);?></div>
<div><label for="fase">Fase</label><?php selectField('fase',$fases,$filtro['fase']);?></div>
<div><label for="origem">Natureza</label><?php selectField('origem',$origens,$filtro['origem']);?></div>
<div><label for="ativo">Estado</label><?php selectField('ativo',[''=>'Todas','0'=>'Inativas','1'=>'Ativas'],$filtro['ativo']);?></div>
<div><label for="res">Exigibilidade</label><?php selectField('res',$resultados,$filtro['res']);?></div>
<div class="wide"><label for="q">Pesquisa por documento, chave ou fundamento</label><?php inputField('q',$filtro['q'],'text',100);?></div>
<div class="filter-actions"><button type="submit" class="primary">Filtrar</button><a href="index.php">Repor</a></div>
</form>
<div class="counts"><div><strong><?=h($tot['n'])?></strong> Regras filtradas</div><div><strong class="ok"><?=h($tot['ativas'])?></strong> Ativas</div><div><strong><?=h((int)$tot['n']-(int)$tot['ativas'])?></strong> Inativas</div></div>
<div class="table-wrap">
<table>
<thead><tr><th>Fase</th><th>Documento / regra</th><th>Natureza</th><th>Exigibilidade</th><th>Prioridade</th><th>Estado</th><th></th></tr></thead>
<tbody>
<?php foreach($linhas as $r):?>
<tr class="<?=((int)$r['cdr_id']===$id?'selected':'')?>">
<td><?=h($r['descr_ctrl_fase'])?></td>
<td><strong><?=h($r['descr_nome']?:'Descritivo '.$r['cdr_descr_cod'])?></strong><small><?=h($r['cdr_chave'])?> · <?=h($r['cdr_fundamento'])?></small></td>
<td><?=h($origens[$r['cdr_origem']]??'Por validar')?></td>
<td><span class="pill <?=((int)$r['cdr_resultado']===2?'pending':'neutral')?>"><?=h($resultados[(string)$r['cdr_resultado']]??'—')?></span></td>
<td><?=h($r['cdr_prioridade'])?></td>
<td><span class="pill <?=((int)$r['cdr_ativo']===1?'active':'neutral')?>"><?=((int)$r['cdr_ativo']===1?'Ativa':'Inativa')?></span></td>
<td><a class="edit" href="<?=h(url($filtro+['pag'=>$pagina,'edit'=>$r['cdr_id']]))?>#editor">Editar</a></td>
</tr>
<?php endforeach;?>
<?php if(!$linhas):?><tr><td colspan="7">Sem regras para os filtros selecionados.</td></tr><?php endif;?>
</tbody>
</table>
</div>
<nav class="pagination" aria-label="Paginação">
<?php if($pagina>1):?><a href="<?=h(url($filtro+['pag'=>$pagina-1]))?>">← Anterior</a><?php endif;?>
<span>Página <?=h($pagina)?> de <?=h($maxPag)?></span>
<?php if($pagina<$maxPag):?><a href="<?=h(url($filtro+['pag'=>$pagina+1]))?>">Seguinte →</a><?php endif;?>
</nav>
</section>
</main>
</body>
</html>
