# PARADISE.DIFF

`#stegano` `#osint` `#hex` `#crypto`

**Флаг:** `DataCity{bl155ful_sh311c0d3_1n_th3_x0r3d_s0n0m4_gr455}`

## Решение

Выдан файл `paradise.jpg`. Картинка открывается как обычное фото холма. Разбор можно начать с изучения метаданных, используя `https://aperi.bug-makers.ru`. Сверху будет видно имя `paradise.jpg`, размер `4.66 MB` и сам холм. Ниже идут блоки анализаторов со значком **Success** или **No result**.

![PARADISE.DIFF · иллюстрация 1](assets/01.webp)

Дальше смотрим 3 блока:

- **File** пишет, что это JPEG `3200x2400`, и называет 2 комментария: `PDX2` и `PDX2-preview`.
- **Exiftool** в поле `Comment` показывает текст второго комментария:

```text
PDX2-preview
Gallery export cache / 1024px proof
Cached preview receipt: DataCity{r3st0r3d_pr3v13w_4rch1v3_v3r1f13d}Receipt belongs to the exported preview, not the full-resolution master.
```

- **Strings** печатает те же 4 строки и еще 20 раз `PXF2`. Рядом с первым `PDX2` в этой выдаче виден мусор сжатых байтов: сам каталог текстом не лежит.

Строка `DataCity{r3st0r3d_pr3v13w_4rch1v3_v3r1f13d}` стоит рядом с пометкой `Gallery export cache / 1024px proof` и текстом, что она относится к уменьшенной копии, а не к полному снимку = ложный флаг. На той же странице Steghide отвечает `could not extract any data`, Jsteg пишет `jpeg does not contain hidden data`. Дальше смотрим комментарий `PDX2` и 20 меток `PXF2`.

![PARADISE.DIFF · иллюстрация 2](assets/02.webp)

JPEG - это цепочка сегментов. Файл начинается с байтов `FFD8`. Дальше идут служебные сегменты: маркер, 2 байта длины и тело. Длина записана старшим байтом вперед и считает сама себя, но не считает маркер. Следующий сегмент начинается сразу после тела.

![PARADISE.DIFF · иллюстрация 3](assets/03.webp)

Два комментария имеют маркер `FFFE`. Первый начинается с байтов `PDX2`, нулевого байта и сжатого zlib каталога. Второй - уже виденный текст `PDX2-preview`. 20 сегментов с маркером `FFEF` начинаются с `PXF2`. Они вставлены между обычными заголовками JPEG, поэтому одного сплошного куска в конце файла нет.

![PARADISE.DIFF · иллюстрация 4](assets/04.webp)

Каталог можно прочитать без оригинала. Из корня папки задания:

```bash
python solution/solve.py --inspect
```

Команда печатает таблицу сегментов и распакованный JSON. Вручную то же самое: взять тело комментария после пяти байт `PDX2` и нуля, распаковать zlib и прочитать JSON:

```json
0x00000002 FFE0 size=   18 prefix=b'JFIF\x00\x01\x01\x01\x00H\x00H'0x00000014 FFFE size=  610 prefix=b'PDX2\x00x\xda\x8d\x93Ko\xdb'
0x00000276 FFFE size=  194 prefix=b'PDX2-preview'
0x00000338 FFEF size=   78 prefix=b'PXF2\x00\x14*$\xcaG\x99\xad'
0x00000386 FFEF size=   78 prefix=b'PXF2\x00*\xee\x89\xd40_6'
0x000003d4 FFE1 size= 4885 prefix=b'Exif\x00\x00MM\x00*\x00\x00'
0x000016e9 FFEF size=   78 prefix=b'PXF2\x00\x1b\x84g1\xc3\x99\xac'0x00001737 FFEF size=   78 prefix=b'PXF2\x00+Z\xa6%\xfc\x9e\xa3'
0x00001785 FFE1 size=10670 prefix=b'http://ns.ad'
0x00004133 FFEF size=   78 prefix=b'PXF2\x00H6\xbe\xd6\xa6n0'
0x00004181 FFEF size=   78 prefix=b'PXF2\x006\xdcw\xed\xad|\xce'
0x000041cf FFED size= 6032 prefix=b'Photoshop 3.'
0x0000595f FFEF size=   78 prefix=b'PXF2\x00\x15\xc0c\x9dD\xdfi'
0x000059ad FFEF size=   78 prefix=b'PXF2\x002\x08\xac\xaf.\xc1*'
0x000059fb FFDB size=   69 prefix=b'\x00\x01\x01\x01\x01\x01\x01\x01\x01\x01\x01\x01'
0x00005a40 FFEF size=   78 prefix=b'PXF2\x00#\xba\x9d\xf8q\xed\xe2'
0x00005a8e FFEF size=   78 prefix=b'PXF2\x00\x1f\xcefQ\x07\xe0\xb1'0x00005adc FFDB size=   69 prefix=b'\x01\x01\x01\x01\x01\x01\x01\x01\x01\x01\x01\x01'
0x00005b21 FFEF size=   78 prefix=b'PXF2\x00Ai\x0b\x84\x05\rG'
0x00005b6f FFEF size=   78 prefix=b'PXF2\x000\xf7sc\xf1Ap'
0x00005bbd FFC0 size=   19 prefix=b'\x08\t`\x0c\x80\x03\x01"\x00\x02\x11\x01'
0x00005bd0 FFEF size=   78 prefix=b'PXF2\x00\x0f\xbe\xb0f\xde\xbb\xbf'
0x00005c1e FFEF size=   78 prefix=b'PXF2\x00\x00\xd17\xd1*\x9a\xc1'0x00005c6c FFC4 size=   33 prefix=b'\x00\x00\x00\x06\x03\x01\x01\x01\x00\x00\x00\x00'
0x00005c8d FFEF size=   78 prefix=b'PXF2\x00\x0f\xae\xec\xc7\x8e\x12\xfb'
0x00005cdb FFEF size=   78 prefix=b"PXF2\x00'\x04\xb9\xd4Y\x13v"
0x00005d29 FFC4 size=   92 prefix=b'\x10\x00\x01\x03\x03\x02\x04\x04\x04\x03\x05\x07'
0x00005d85 FFEF size=   78 prefix=b'PXF2\x00E\xe8\x10\xd3\x19\x8fw'
0x00005dd3 FFEF size=   78 prefix=b'PXF2\x00\x02\xed\xbaA\xda\xca='0x00005e21 FFC4 size=   31 prefix=b'\x01\x00\x01\x05\x01\x01\x01\x01\x00\x00\x00\x00'
0x00005e40 FFEF size=   78 prefix=b'PXF2\x00\n\x9f\xff\xady\xc61'
0x00005e8e FFC4 size=   81 prefix=b'\x11\x00\x01\x04\x00\x05\x02\x04\x04\x04\x05\x04'
0x00005edf FFEF size=   78 prefix=b"PXF2\x00/7\x15\x8a\xf0z'"
0x00005f2d FFDA size=   14 prefix=b'\x03\x01\x00\x02\x11\x03\x11\x00?\x00'
{
  "archive": "PARADISE.DIFF/2",
  "source_bytes": 4884904,
  "source_sha256": "6f6478615227223aa43cbfec6fbb020e6fb82f9e0eac080ec9ef565eda49ebf3",
  "carrier": {
    "marker": "APP15",
    "header": ">4sI8s",
    "magic": "PXF2",
    "window_bytes": 4096,
    "mask": "SHAKE-256",
    "domain_hex": "504458322f6c65616600",
    "mask_input": "domain || source[window:window+4096] || nonce"
  },
  "leaf": {
    "header": ">HH",
    "fields": [
      "x",
      "width"
    ],
    "values": "width unsigned u16be",
    "checksum": "trailing u32be CRC32 of all preceding plaintext leaf bytes"
  },
  "repair": {
    "field": 257,
    "coefficients": 8,
    "leaves": 20,
    "equation": "y[x,c] = sum(a[j,c] * x**j, j=0..7) mod 257",
    "layout": "a rows in increasing j, each left to right",
    "reel_bytes": 194
  },
  "reel": {
    "mask": "SHAKE-256",
    "domain_hex": "504458322f7265656c00",
    "mask_input": "domain || raw SHA256(source)",
    "compression": "zlib",
    "envelope": "PDL2 || u32be length || payload || SHA256(payload)"
  },
  "credit": "Simon Goldin; CC BY-SA 3.0; archival JPEG service segments added; image scan unchanged"
}
```

В каталоге есть размер исходного файла и его SHA-256. Маски листов считаются от точных байтов оригинала.

Холм на снимке - то же место, что на обоях Bliss, но выдан осенний кадр с виноградником, а не зеленые обои Windows XP. Поиск приводит на страницу [Bliss location, Sonoma Valley in 2006.jpg](https://commons.wikimedia.org/wiki/File:Bliss_location,_Sonoma_Valley_in_2006.jpg). Автор - Simon Goldin. Под изображением нажимаем **Original file** и скачиваем [полный JPEG](https://upload.wikimedia.org/wikipedia/commons/b/be/Bliss_location%2C_Sonoma_Valley_in_2006.jpg). Это `3200 x 2400` и 4 884 904 байта. Сохраняем его в корне папки задания как `original.jpg`.

![PARADISE.DIFF · иллюстрация 5](assets/05.webp)

Проверяем хеш скачанного файла:

```bash
python -c "import hashlib; from pathlib import Path; print(hashlib.sha256(Path('original.jpg').read_bytes()).hexdigest())"
```

Получается:

```text
6f6478615227223aa43cbfec6fbb020e6fb82f9e0eac080ec9ef565eda49ebf3
```

У каждого листа `PXF2` после сигнатуры идут смещение окна в оригинале (4 байта) и nonce (8 байт). Остаток листа закрыт маской той же длины. Ее дает `SHAKE-256` от 3 кусков подряд: служебный префикс листа из поля `carrier.domain_hex`, 4096 байт оригинала с указанного смещения и nonce. Префикс читаем через `bytes.fromhex`. Открытый лист получается побайтовым XOR остатка с этой маской.

В открытом листе сначала 2 числа по 2 байта: координата `x` и ширина строки. Потом 25 чисел, тоже по 2 байта. В конце 4 байта CRC32 всего, что было до них. Числа больше 255 здесь нормальны: счет идет по модулю 257.

Проверяем CRC32. 4 листа из 20 битые, их выбрасываем. Остается 16 листов с верной суммой. Этого мало: 3 листа подменены вместе с пересчитанной CRC32. Порядок сегментов в файле тоже не задает порядок данных. Для восстановления нужна координата `x`.

Раздел `repair` каталога говорит, что каждый из 25 столбцов - значения одного многочлена степени не выше 7. Неизвестны 8 коэффициентов на столбец, поэтому хватает любых 8 честных листов с разными `x`.

Ложные листы ищем методом `Берлекэмпа - Уэлча` по модулю 257. На 16 строках и 8 коэффициентах так находится до 4 ошибок. Согласованное решение получается для 3. Их координаты:

```text
36, 112, 139
```

После удаления этих трех строк остаются 13 согласованных:

```text
24, 26, 32, 92, 100, 102, 106, 138, 160, 171, 208, 217, 245
```

Берем любые 8 из них и восстанавливаем коэффициенты. Проверяем получившиеся многочлены на остальных 5 честных листах. Выходит 200 чисел, по 8 коэффициентов на каждый из 25 столбцов. Читаем их с коэффициента нулевой степени. Все значения должны быть от 0 до 255. Поле `repair.reel_bytes` оставляет первые 194 байта. Последние 6 нулей - дополнение, их отбрасываем.

Эти 194 байта закрыты второй маской из раздела `reel`. Снова SHAKE-256: к префиксу катушки дописываются 32 сырых байта SHA-256 оригинала, а не 64 символа его шестнадцатеричной записи. Снимаем маску XOR и распаковываем zlib.

Внутри контейнер `PDL2`: 4 байта сигнатуры, 4 байта длины, нагрузка и SHA-256 этой нагрузки. Нагрузка - 143 байта машинного кода.

Оригинал должен лежать в `original.jpg` в корне папки задания (для солвера):

```bash
python solution/solve.py --image player/paradise.jpg --original original.jpg --dump-dir analysis
```

В выводе будут 16 листов с верной CRC32, 4 отброшенных, 3 ложные координаты, 13 согласованных листов, длина на 194 байта и нагрузка на 143 байта. Промежуточные файлы попадут в папку `analysis`. Пейлоад:

```text
4831c94881e9f3ffffff488d05efffffff48bb8ea2fe12a0d2f02b48315827482df8ffffffe2f4c61ad170c9bcdf58e6a26742f48da24de68f9d46fe8018158ea2fe77c3ba9f0ba9e69f66c191995ff7d99c7e91e7c54dfbcea161c8e1c11aed929a21ffe39e74facacd4dd8e28218eafd8d22cee29d1fd1c58c2695e78d0c8ef4a946feb8cb7381a7fe12a0d2f02b
```

Открываем `analysis/payload.bin`. Начало `48 31 c9 48 81 e9` и короткий цикл в конце - это стаб, который расшифровывает свое тело повторяющимся XOR. Ключ лежит в байтах с 19-го по 26. Тело начинается со смещения `0x27`, после 39-байтного стаба, и состоит из 13 блоков по 8 байт.

```python
from pathlib import Path
import re

payload = Path("analysis/payload.bin").read_bytes()
key = payload[19:27]
body = bytes(value ^ key[i % 8] for i, value in enumerate(payload[0x27:]))
flag = re.search(rb"DataCity\{[A-Za-z0-9_]+\}", body).group().decode("ascii")
print(flag)
```

Последняя строка его вывода - флаг:

```bash
python solution/solve.py --image player/paradise.jpg --original original.jpg
```

Или:

```text
PS C:\Users\test\Desktop > python -c "from pwn import xor,unhex; p=unhex('4831c94881e9f3ffffff488d05efffffff48bb8ea2fe12a0d2f02b48315827482df8ffffffe2f4c61ad170c9bcdf58e6a26742f48da24de68f9d46fe8018158ea2fe77c3ba9f0ba9e69f66c191995ff7d99c7e91e7c54dfbcea161c8e1c11aed929a21ffe39e74facacd4dd8e28218eafd8d22cee29d1fd1c58c2695e78d0c8ef4a946feb8cb7381a7fe12a0d2f02b'); print(xor(p[39:], p[19:27]))"

b"H\xb8/bin/sh\x00\x99PT_Rfh-cT^R\xe8>\x00\x00\x00echo 'DataCity{bl155ful_sh311c0d3_1n_th3_x0r3d_s0n0m4_gr455}'\x00VWT^j;X\x0f\x05\x00\x00\x00\x00\x00\x00"
```

Итоговый полученный текст:

```text
DataCity{bl155ful_sh311c0d3_1n_th3_x0r3d_s0n0m4_gr455}
```
