<?php

//Variaveis conexão ao servidor
$myHost = "localhost";
//$myHost = "mdb1";
$user = "root";
$password = "psousa3pl#1968";
//Bases de Dados
$myDatabase = "compras";
$pgDatabase = "cadastro";

//PDO - Connection to MySQL
$mysqlConn = new PDO("mysql:host=$myHost;dbname=$myDatabase", $user, $password);

if($mysqlConn === false) {
    echo "Ocorreu um erro com a conexão";
    exit();
}