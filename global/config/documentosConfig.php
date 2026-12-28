<?php

return [

    'raiz' => __DIR__.'/../../producao/processos/documentos',

    'autorizar' => static function (int $processo): bool {

        // Autorização provisória.
        // Aplicação de consulta em rede interna.
        // Integrar futuramente a autenticação centralizada.

        return $processo > 0;
    }

];