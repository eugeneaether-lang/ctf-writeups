<?php
// Database access for «Хранилище» — M1 "Filtered but Not Safe".
//
// The web app connects as a SELECT-only MySQL user (see db/init/01-schema.sql). That is a
// deliberate hardening choice: the SQL injection is real, but the account cannot write files
// (no FILE privilege → no INTO OUTFILE web shell), stack queries, or modify data. The whole
// challenge is a *read* primitive, and the flag lives in a table the normal search never touches.

function db(): mysqli
{
    static $conn = null;
    if ($conn instanceof mysqli) {
        return $conn;
    }
    $host = getenv('DB_HOST') ?: '127.0.0.1';
    $user = getenv('DB_USER') ?: 'webapp';
    $pass = getenv('DB_PASS') ?: 'webapp_ro_pw';
    $name = getenv('DB_NAME') ?: 'library';

    mysqli_report(MYSQLI_REPORT_OFF); // we surface query errors ourselves, not as exceptions
    $conn = @new mysqli($host, $user, $pass, $name);
    if ($conn->connect_errno) {
        http_response_code(503);
        header('Content-Type: text/plain; charset=utf-8');
        echo "Каталог временно недоступен (база данных не отвечает).";
        exit;
    }
    $conn->set_charset('utf8mb4');
    return $conn;
}

// A separate least-privilege identity can mutate only reader-owned collections.
function collectionDb(): mysqli
{
    static $conn = null;
    if ($conn instanceof mysqli) return $conn;
    $conn = @new mysqli(getenv('DB_HOST') ?: 'db', 'collection_rw', 'collection_local_pw', getenv('DB_NAME') ?: 'library');
    if ($conn->connect_errno) {
        http_response_code(503);
        exit('Хранилище подборок временно недоступно.');
    }
    $conn->set_charset('utf8mb4');
    mysqli_report(MYSQLI_REPORT_OFF);
    return $conn;
}
