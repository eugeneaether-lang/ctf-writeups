#!/bin/bash
# Insert the per-instance flag into service_notes. Runs during MySQL initdb (after the schema),
# reading $FLAG from the environment. The flag charset is DataCity{[0-9A-Za-z_]+}, so no SQL
# escaping is required; we still bind it as a parameter to be safe.
set -e

FLAG_VALUE="${FLAG:?Missing FLAG at database initialization}"

mysql --protocol=socket -uroot -p"${MYSQL_ROOT_PASSWORD}" library <<SQL
SET NAMES utf8mb4;
SET @flag := '${FLAG_VALUE}';
INSERT INTO service_notes (kind, note) VALUES ('flag', @flag);
SQL

echo "seeded flag row into library.service_notes"
