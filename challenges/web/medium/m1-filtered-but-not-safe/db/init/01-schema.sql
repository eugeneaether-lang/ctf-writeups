-- Schema + seed for «Хранилище». Runs once on first boot of the MySQL container.
-- The web app connects as `webapp`, which has SELECT-only on this database (no FILE, no writes,
-- no other schema) — so the injection is a pure read primitive.

-- Import this file as utf8mb4 (the initdb client can default to latin1, which would
-- double-encode the Cyrillic seed data and break the catalog search).
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS library CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE library;

CREATE TABLE books (
  id     INT PRIMARY KEY AUTO_INCREMENT,
  title  VARCHAR(200) NOT NULL,
  author VARCHAR(120) NOT NULL,
  year   INT,
  shelf  VARCHAR(20)
) ENGINE=InnoDB;

INSERT INTO books (title, author, year, shelf) VALUES
  ('Слово о полку Игореве', 'Аноним', 1800, 'Р-01-14'),
  ('Арифметика', 'Леонтий Магницкий', 1703, 'Р-02-03'),
  ('Букварь', 'Карион Истомин', 1694, 'Р-02-07'),
  ('Апостол', 'Иван Фёдоров', 1564, 'Р-00-01'),
  ('Апостол', 'Иван Фёдоров', 1574, 'Р-03-17'),
  ('Грамматика словенская', 'Мелетий Смотрицкий', 1619, 'Р-01-09'),
  ('Путешествие из Петербурга в Москву', 'А. Н. Радищев', 1790, 'Р-03-12'),
  ('Российская грамматика', 'М. В. Ломоносов', 1755, 'Р-03-01'),
  ('История государства Российского. Том I', 'Н. М. Карамзин', 1818, 'Р-04-05'),
  ('Толковый словарь живого великорусского языка', 'В. И. Даль', 1863, 'Р-05-08'),
  ('Летопись по Лаврентьевскому списку', 'Аноним', 1377, 'Р-00-04'),
  ('Часословъ', 'Пётр Мстиславец', 1565, 'Р-00-02'),
  ('Юности честное зерцало', 'Аноним', 1717, 'Р-02-11');

-- Internal, non-catalog table. The normal search never selects from it; reaching it is the goal.
CREATE TABLE service_notes (
  id   INT PRIMARY KEY AUTO_INCREMENT,
  kind VARCHAR(40) NOT NULL,
  note VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

INSERT INTO service_notes (kind, note) VALUES
  ('reminder', 'Сверить инвентарные номера полки Р-05 до конца квартала.'),
  ('reminder', 'Заказать бескислотные короба для рукописного фонда.');
-- the 'flag' row is inserted by 02-flag.sh from $FLAG

-- SELECT-only application account.
CREATE USER IF NOT EXISTS 'webapp'@'%' IDENTIFIED BY 'webapp_ro_pw';
GRANT SELECT ON library.* TO 'webapp'@'%';

CREATE TABLE collections (
  id INT PRIMARY KEY AUTO_INCREMENT,
  title VARCHAR(160) NOT NULL,
  criterion TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE USER IF NOT EXISTS 'collection_rw'@'%' IDENTIFIED BY 'collection_local_pw';
GRANT SELECT, INSERT, DELETE ON library.collections TO 'collection_rw'@'%';
FLUSH PRIVILEGES;
