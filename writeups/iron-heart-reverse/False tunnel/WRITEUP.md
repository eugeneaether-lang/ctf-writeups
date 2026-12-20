# False tunnel

`#reverse` `#windows` `#ransomware`

**Флаг:** `DataCity{c0Ngr4ts_n0w_y0u_c4n_D3crypt_y0ur_f1l35}`

## Изучение строк

По строкам посмотрим версию билда:

![False tunnel · иллюстрация 1](assets/01.webp)

Наш поддельный VPN занимает версию 0.5.3. Найдем оригинальный файл. `SHA256 - 32717d15b57965adf78b33f61db32cb26e11759dd78d441a218dd349c731a160` Сравним выводы DiE:

![False tunnel · иллюстрация 2](assets/02.webp)

Слева - поддельный wireguard. Заметим тут добавленные секции (в которых и должна быть полезная нагрузка):

![False tunnel · иллюстрация 3](assets/03.webp)

![False tunnel · иллюстрация 4](assets/04.webp)

Проведем также `bindiff` анализ:

![False tunnel · иллюстрация 5](assets/05.webp)

По описанию задания известно, что данный "вредоносный" файл:

- шифрует только `.jpg`
- делает это в какой-то определенно директории

Для определения данной папки воспользуемся утилитой `Procmon` с фильтрами на имя процесса `wireguard.exe`:

![False tunnel · иллюстрация 6](assets/06.webp)

Далее заметим следующую операцию `readfile` в ивентах:

![False tunnel · иллюстрация 7](assets/07.webp)

Наш процесс обращался к директории `vzlom` - это и есть та самая директория, в которой происходит шифрование файлов. Проверим это:

![False tunnel · иллюстрация 8](assets/08.webp)

![False tunnel · иллюстрация 9](assets/09.webp)

![False tunnel · иллюстрация 10](assets/10.webp)

![False tunnel · иллюстрация 11](assets/11.webp)

![False tunnel · иллюстрация 12](assets/12.webp)

![False tunnel · иллюстрация 13](assets/13.webp)

Добавил 40 байт.

![False tunnel · иллюстрация 14](assets/14.webp)

![False tunnel · иллюстрация 15](assets/15.webp)

![False tunnel · иллюстрация 16](assets/16.webp)

![False tunnel · иллюстрация 17](assets/17.webp)

![False tunnel · иллюстрация 18](assets/18.webp)

![False tunnel · иллюстрация 19](assets/19.webp)

![False tunnel · иллюстрация 20](assets/20.webp)

В самое начало добавляется заголовок `46 4C 54 32` FLT2 - 4 байта. Следующие 4 байта - размер изначального файла (например для 3 картинки).

![False tunnel · иллюстрация 21](assets/21.webp)

Надо полностью узнать формат шифрования и заголовок, дальнейшие данные пока неясны и являются высокоэнтропийными. Рассмотрим импорты:

![False tunnel · иллюстрация 22](assets/22.webp)

У оригинального есть только `kernel32.dll`, а тут добавляются сразу 2 криптобиблиотеки. При запуске в дебаггере будем ставить остановку на их функциях. `advapi32.dll` - содержит API CryptoAPI (CryptAcquireContext, CryptEncrypt и т.д.) `bcrypt.dll` - современный CryptoAPI (CNG, Next Generation Cryptography)

> **При этом** `advapi32.dll` **будет ложной веткой, что будет видно далее**

Все загружаемые библиотеки можем ловить так:

```text
bp LdrLoadDll
```

## Ложная ветка `advapi32.dll`

При отладке выйдем из `ntdll.dll` и проведем трассировку с отладкой.

![False tunnel · иллюстрация 23](assets/23.webp)

```text
{p:cip} | {a:cip} | {i:cip}
mod.base(cip) == mod.base("bcrypt.dll") &&  mod.base("advapi32.dll") && mod.user()
```

![False tunnel · иллюстрация 24](assets/24.webp)

Сперва полностью просмотрим все выполняемые функции с параметрами.

![False tunnel · иллюстрация 25](assets/25.webp)

Мы увидим 2 развивающиеся ветки:

- Импортирование `DES-CBC` ключа `WG-Fall!`
- `AES-256-CBC`, `PKCS#7`, KDF = `PBKDF2-HMAC-SHA256`, пароль `Vzl0mWG!`, IV = `DA BD AB DA BD AB DA BD AB DA BD AB DE AD BE EF` и само **шифрование** Т.е. импорт DES-ключа - приманка. Далее для детального рассмотрения нас будут интересовать:
- `BCryptOpenAlgorithmProvider` открытие криптопровайдера, **Основной AES- FLT2**
- `BCryptDeriveKeyPBKDF2` пароль `Vzl0mWG!`, соль **16 байт из FLT2** (offset 8 в `.locked`), **1 итерация**, выход **32 байта**.
- `BCryptGetProperty` / `BCryptSetProperty` Настройка PRF/буферов внутри KDF
- `BCryptCreateHash` **HMAC-SHA256** (содержимое PBKDF2)
- `BCryptSetProperty` Режим **CBC**, padding **PKCS#7**.
- `BCryptGenerateSymmetricKey` Ключ из **32 байт после PBKDF2**
- `BCryptGenRandom` Случайные байты - часто **16 байт соли** для **нового** FLT2-заголовка при шифровании
- `BCryptDeriveKeyPBKDF2` **Второй** PBKDF2: тот же пароль `Vzl0mWG!`, **другая соль** (из только что сгенерированной для `*.jpg.locked` или из заголовка другого файла).

> **Пароль** `Vzl0mWG!` **сам по себе файл не открывает.**
>
> Программа берёт эти 8 байт и 16 байт соли из заголовка `.locked` (они лежат открытым текстом со смещения `0x08`) и один раз прогоняет их через `PBKDF2-HMAC-SHA256`. На выходе получается 32 байта. Вот эти 32 байта и есть ключ `AES-256`.

Для подтверждения всех этих данных удобно будет использовать плагин `ManyTypes` для изучения структуры, например `PLAINTEXTKEYBLOB` - формат незашифрованного блоба CryptoAPI.

![False tunnel · иллюстрация 26](assets/26.webp)

В этой ветке видим `aiKeyAlg` = 0x00006601 - симметричное шифрование DES.

[https://learn.microsoft.com/ru-ru/windows/win32/seccrypto/alg-id](https://learn.microsoft.com/ru-ru/windows/win32/seccrypto/alg-id)

| Поле | Значение здесь | Смысл |
| --- | --- | --- |
| `bType` | `8` | вид блоба: plaintext |
| `bVersion` | `2` | текущая версия формата |
| `reserved` | `0` | не используется |
| `aiKeyAlg` | `0x6601` | алгоритм `CALG_DES` |
| `dwKeySize` | `8` | длина ключа в байтах |
| `rgbKeyData[8]` | `WG-Fall!` | сам ключ DES |

Заново открыть блоб на текущем `RDX`:

```text
dt PLAINTEXTKEYBLOB, rdx, 0
```

Другое подтверждение:

![False tunnel · иллюстрация 27](assets/27.webp)

Режим CBC:

![False tunnel · иллюстрация 28](assets/28.webp)

Теперь исследуем реальную ветку шифрования: Ниже пароль для ключа

![False tunnel · иллюстрация 29](assets/29.webp)

По `rsp+28` видим длину соли - 16 байт (всегда рандомная), записывается по смещению `0x08` (это можно подтвердить шифрованием файла и сверкой со значением соли из `BCryptDeriveKeyPBKDF2`)

![False tunnel · иллюстрация 30](assets/30.webp)

`[rsp+30]` - 1 итерация

Далее `BCryptSetProperty` ловим и увидим режим CBC.

![False tunnel · иллюстрация 31](assets/31.webp)

В `BCryptGenerateSymmetricKey` увидим AES `BCryptDecrypt`: В `RAX` будет IV:

![False tunnel · иллюстрация 32](assets/32.webp)

`DA BD AB DA BD AB DA BD AB DA BD AB DE AD BE EF` Проделывая подобные операции получим вывод о заголовке зашифрованного файла:

| Смещение | Размер | Поле | Содержимое |
| --- | --- | --- | --- |
| `0x00` | 4 | magic | `46 4C 54 32` (`FLT2`, число `0x32544C46`, little-endian) |
| `0x04` | 4 | `plain_size` | длина JPEG до паддинга, little-endian |
| `0x08` | 16 | salt | случайная соль PBKDF2 |
| `0x18` | до конца | ciphertext | AES-256-CBC, паддинг PKCS#7, длина кратна 16 |

Пробуем расшифровать файл в `cyberchef`:

![False tunnel · иллюстрация 33](assets/33.webp)

Удалим байты заголовка, оставив шифротекст:

![False tunnel · иллюстрация 34](assets/34.webp)

Посчитаем ключ:

![False tunnel · иллюстрация 35](assets/35.webp)

`6FE726CD3B7A7A75427D9DE61CA7D1338A4483B03771A3888087EA423B2C2BC5` IV - `DABDABDABDABDABDABDABDABDEADBEEF` Расшифровываем и собираем изображение:

![False tunnel · иллюстрация 36](assets/36.webp)

При парсинге QR получим `DataCity{c0Ngr4ts_n0w_y0u_c4n_D3crypt_y0ur_f1l35}`

## Статический анализ - решение

В сегментах к обычному WireGuard пристыкованы свои секции, и точка входа PE стоит на `0xC6B000`, секция `.ftboot`.

| Секция | Старт | Что внутри |
| --- | --- | --- |
| `.ftboot` | `0xC6B000` | стаб входа и свой импорт |
| `.ftcode` | `0xC31000` | код локера |
| `.ftrdat` | `0xC33000` | IAT `bcrypt` / `advapi32` и строки |
| `.ftmap` | `0xC65000` | 24 байта карты и 5 байт токена пути |
| `.ftseed` | `0xC66000` | 24 байта второй таблицы |
| `.cfgold` `.recover` `.vault.bind` | - | текстовые приманки |
| `.enclave` | - | BLA)))))))))))))))))))))))))))) |

Слева в окне Functions IDA показывает `internal/cpu`, `bytealg`, `reflectlite`. Это Go-рантайм самого WireGuard 0.5.3. Шифрование картинки лежит в `.ftcode`

## Пункт назначения EP

![False tunnel · иллюстрация 37](assets/37.webp)

Стаб в `.ftboot` сохраняет регистры, вызывает `sub_C318B0`, восстанавливает их и уходит в оригинальный старт:

```text
.ftboot:0xC6B027  call  sub_C318B0
.ftboot:0xC6B053  jmp   rt0_amd64_windows
```

`sub_C318B0` делает 3 вызова и возвращает 0:

```text
call sub_C31070    ; DES, приманка
call sub_C31000    ; холостой прогон AES
call sub_C318D0    ; путь и шифрование jpg
```

Локер отрабатывает до основной программы. Уже готовый `.locked` открывается разбором `sub_C311A0`

## Приманка c поиском строк

![False tunnel · иллюстрация 38](assets/38.webp)

`sub_C31070` собирает ключ CryptoAPI:

```text
mov  dword ptr [rbp+pbData], 208h     ; PLAINTEXTKEYBLOB, версия 2
mov  dword ptr [rbp+var_14], 6601h    ; CALG_DES
lea  r8, aWgFallS                     ; 8 байт "WG-Fall!"
mov  dword ptr [rsp+20h], 0F0000040h  ; CRYPT_VERIFYCONTEXT | CRYPT_SILENT
call CryptAcquireContextW             ; PROV_RSA_FULL
call CryptImportKey
call CryptSetKeyParam                 ; KP_MODE = 1, CBC
call CryptDecrypt
```

`208h` на стеке это байты `08 02 00 00`: тип блоба 8, версия 2. `6601h` это `CALG_DES`. Ключ копируется циклом ровно на 8 байт со строки `WG-Fall!` по `0xC33148`.

Рядом текстом лежат ещё настройки, их видно в Hex View:

- `.cfgold`: `DES-EDE3-CBC`, `PBKDF2-HMAC-SHA1`, `iterations=4096`, `password=WG-Fallback!`
- `.recover`: `AES-256-CTR`, `iterations=10000`
- `.vault`: `RSA_FULL` и `recovery_token=DataCity{stale_vault_recovered}`
- `.bind`: `magic=0xDE5CBEEF`, `cipher=CALG_DES`, `key=Locker-F8!` Этими паролями `sokolov_badge.jpg.locked` не открывается.

## Откуда берутся пароль и IV

Их собирает `sub_C31C50`. Hex-Rays на ней короткий:

```text
*(_BYTE *)(out + i) =
    __builtin_rotateleft8(*(BYTE *)(i + 0xC66000), i & 7)
    ^ (29 * i + 83)
    ^ byte_C65000[(5 * i + 7) % 24];
```

`0xC66000` это `.ftseed`, `byte_C65000` это `.ftmap`. Цикл идёт, пока `i < 0x18`.

![False tunnel · иллюстрация 39](assets/39.webp)

По листингу то же самое, база вынесена в регистр:

```text
lea   rbx, 0C30000h
movzx eax, byte ptr [r8+rbx+36000h]   ; 0xC30000+0x36000 = 0xC66000, .ftseed
and   edx, 7
shr   r9b, cl
shl   al, cl
or    r9b, al                         ; rol8(seed, i & 7)
movzx edx, byte ptr [rcx+rbx+35000h] ; 0xC65000, .ftmap
imul  ecx, eax, 1Dh
add   cl, 53h                         ; 0x1D*i + 0x53
xor   dl, cl
xor   dl, r9b
mov   [r11+r8], dl
cmp   r8d, 18h
```

`mov eax, 0AAAAAAABh` / `mul` / `shr edx, 4` делит индекс на 24 и оставляет остаток. Так выбирается байт карты. Сами таблицы:

![False tunnel · иллюстрация 40](assets/40.webp)

```text
.ftmap  byte_C65000  db 0C7h, 0BEh, 9Ah, 7Ah, 96h, 0EFh, 08h, 7Ch, 1Ah, 62h, 34h, 98h
                     db 89h, 0B4h, 57h, 81h, 0BEh, 0FCh, 0FCh, 4Fh, 0F8h, 89h, 0C2h, 60h
        byte_C65018  db 1Bh, 0DAh, 0BFh, 69h, 54h
.ftseed 0xC66000     db 79h, 0C1h, 47h, 0Bh, 0Dh, 4Dh, 0CBh, 87h, 81h, 0B9h, 2Fh, 0E3h
                     db 0D5h, 05h, 73h, 1Fh, 09h, 31h, 97h, 3Bh, 1Dh, 3Dh, 9Bh, 37h
```

5 байт `byte_C65018` в пароль не входят. Скрипт повторяет цикл:

```python
map_bank = bytes.fromhex("c7be9a7a96ef087c1a62349889b45781befcfc4ff889c260")
seed_bank = bytes.fromhex("79c1470b0d4dcb8781b92fe3d505731f0931973b1d3d9b37")
fields = bytearray(24)
for i in range(24):
    shift = i & 7
    seed = seed_bank[i]
    rotated = ((seed << shift) | (seed >> (8 - shift))) & 0xFF
    fields[i] = map_bank[(i * 5 + 7) % 24] ^ rotated ^ ((0x53 + 29 * i) & 0xFF)
print(bytes(fields[:8]))   # b'Vzl0mWG!'
print(fields[8:].hex())    # dabdabdabdabdabdabdabdabdeadbeef
```

Первые 8 байт - пароль `Vzl0mWG!`. Байты с 8-го по 23-й - IV, он всегда один: `DA BD AB DA BD AB DA BD AB DA BD AB DE AD BE EF` В `.locked` этого IV нет и его даёт только этот цикл.

## Как из пароля получается ключ

Расшифровка буфера в `sub_C311A0`. Она зовёт `sub_C31C50`, копирует 16 байт IV из хвоста собранных 24 байт и идёт в bcrypt.

![False tunnel · иллюстрация 41](assets/41.webp)

```text
call  sub_C31C50
; цикл копирует 16 байт в pbIV

mov   r9d, 8
lea   rdx, aWgFallS
call  j_BCryptOpenAlgorithmProvider

mov   [rsp+cIterations], r13   ; r13 = 1
mov   r8d, 8                   ; cbPassword
mov   [rsp+cbSalt], esi        ; esi = 10h
mov   [rsp+cbDerivedKey], edi  ; edi = 20h
call  j_BCryptDeriveKeyPBKDF2

lea   rdx, pszAlgId            ; L"AES"
call  j_BCryptOpenAlgorithmProvider

lea   r8, pbInput              ; L"ChainingModeCBC"
lea   rdx, pszProperty         ; L"ChainingMode"
call  j_BCryptSetProperty

call  j_BCryptGenerateSymmetricKey
call  j_BCryptDecrypt          ; padding info = NULL, флаг = 0
```

Метка `aWgFallS` стоит на `WG-Fall!` по `0xC33148`. Указатель первого `BCryptOpenAlgorithmProvider` на 8 байт дальше, `0xC33150`, там UTF-16 `SHA256`. Флаг открытия `8` это `BCRYPT_ALG_HANDLE_HMAC_FLAG`. Второй вызов берёт `AES` с `0xC33160`. `BCryptSetProperty` ставит режим: имя `ChainingMode` (`0xC33188`), значение `ChainingModeCBC` (`0xC33168`).

`PBKDF2-HMAC-SHA256` 1 раз перемешивает пароль `Vzl0mWG!` и 16 байт соли из файла и отдаёт 32 байта. Эти 32 байта и есть ключ AES-256. Итерация 1 - перед вызовом стоит `mov r13d, 1`. Соль у каждого файла своя, ключ поэтому тоже свой. IV общий и в PBKDF2 не входит.

`BCryptDecrypt` вызван с нулевым флагом. PKCS#7 снимает сама функция: длина кратна 16, последний байт N от 1 до 16, последние N байт равны N, длина без них равна `plain_size` из заголовка.

В `sokolov_badge.jpg.locked` числа: Файл 815992 байта, `plain_size` 815953. До кратности 16 не хватает 15 байт, перед шифрованием дописано пятнадцать байт `0x0F`, шифротекст 815968 байт. Соль `65 BC 53 98 80 97 E8 80 B0 0A 6E D4 56 87 FB 4F`. PBKDF2 от неё и `Vzl0mWG!` даёт `6FE726CD3B7A7A75427D9DE61CA7D1338A4483B03771A3888087EA423B2C2BC5`.

## Как устроен файл

Пишет его `sub_C31CE0`, тремя `WriteFile`:

![False tunnel · иллюстрация 42](assets/42.webp)

```text
mov  dword ptr [rbp-18h], 32544C46h   ; байты 46 4C 54 32, "FLT2"
mov  r8d, 8
call WriteFile                        ; magic и plain_size
mov  r8d, 10h
call WriteFile                        ; 16 байт соли
mov  r8, r15
call WriteFile                        ; шифротекст
call DeleteFileW
```

| Смещение | Размер | Поле |
| --- | --- | --- |
| `0x00` | 4 | `FLT2` (`0x32544C46`) |
| `0x04` | 4 | длина JPEG до паддинга |
| `0x08` | 16 | соль PBKDF2 |
| `0x18` | до конца | AES-256-CBC |

Соль перед записью берётся `BCryptGenRandom` на 16 байт. Расшифровка:

```python
import hashlib
from pathlib import Path
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

data = Path(r"sokolov_badge.jpg.locked").read_bytes()
magic = int.from_bytes(data[0:4], "little")
plain_size = int.from_bytes(data[4:8], "little")
salt, blob = data[8:24], data[24:]
assert magic == 0x32544C46
key = hashlib.pbkdf2_hmac("sha256", b"Vzl0mWG!", salt, 1, dklen=32)
iv = bytes.fromhex("dabdabdabdabdabdabdabdabdeadbeef")
plain = Cipher(algorithms.AES(key), modes.CBC(iv)).decryptor().update(blob)
plain = plain[:-plain[-1]]
assert len(plain) == plain_size and plain[:3] == b"\xff\xd8\xff"
Path(r"sokolov_badge.jpg").write_bytes(plain)
```

## Когда программа шифрует сама

Смотрим `sub_C31AF0`.

![False tunnel · иллюстрация 43](assets/43.webp)

```text
lea  r11, byte_C65018
imul edx, eax, 33h
add  dl, 6Dh
xor  r8b, dl
cmp  r10d, 5
```

5 байт `1B DA BF 69 54` складываются с `0x6D + 0x33*i`:

```python
route = bytes.fromhex("1bdabf6954")
print(bytes(route[i] ^ ((0x6D + 0x33 * i) & 0xFF) for i in range(5)))
# b'vzlom'
```

После `\` (`5Ch`) или `/` (`2Fh`) сравниваются 5 символов. Буква из диапазона `41h..5Ah` получает `+20h`, `A` становится `a`. После пятого символа снова разделитель или 0. Если совпало, `sub_C318D0` берёт каталог exe (`GetModuleFileNameW`, имя файла отрезается) и шифрует в нём `*.jpg`. Хвост имени проверяется константами `2Eh 6Ah 70h 67h`, это `.jpg`. Подпапки не обходятся. Новый файл пишется тем же FLT2 и тем же AES, соль каждый раз новая, исходный jpg удаляется.

`sub_C31000` при старте зовёт ту же `sub_C311A0` на 32 нулевых байтах. До файла игрока этот вызов не доходит. `sub_C31AB0` считает djb2 (`5381`, множитель `21h`) и только при совпадении с константой берёт `GetProcAddress`. На разбор `.locked` это не влияет.
