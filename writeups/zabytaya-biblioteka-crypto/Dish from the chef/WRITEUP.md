# Dish from the chef

`#crypto`

**Флаг:** `DataCity{fr0m_b4s3_t0_b4s3_unt1l_th3_pl4t3_1s_cl34n_c00k1ng}`

## Решение

Дан файл `cooking.mal` (расширение не имеет ничего общего с файлом и применялось для попытки запутать LLM-модели):

```text
3C6S31hCKE2f1s(9N#Fh:i:>/=ClMiFDOcL7V?.U=CXihB2N>
[:0BJE3,3&B6YSP`6?,S7A8PmO0lqSN2fh<"3(R^LE]$7/AQ!MdE+N'ZDc1dF;H@F!Fa-JTG%EOBF*:AiF>m'0=\Na/G'5l\@5KrAB.u)CC2m0+6>JSrG><HU:e=>aE(EAeB1-`]@SBcq;I`Ni6r.G^5u`&D1IF-3C-ts!;,:,73+t'Y1du1p;)^d4<Ff]DH?:u08OIQ-CJIAR1Lt]5CK+2F1.Y)Q0PaTu6?
lQd3GV`,F%T/:7qY.WGY9u*:0KJV9k\WWAS,US:Gta:;Kl5RD*`#NA4]4'0K=2V>";D7G"QdADJ`$c0LJ]
<G@OWC9MBMRCdgs/<^Kr%7l41%6!%_pC0=XmD,+2X7:^1BFDP#g0MOK71IX#X<&&>O1J1Y=Ak#O46$.?g9k-as@n0[DF_GqnCH".J8T%UK1LW1277h/k6Y&eD1cAERG;j1oDDX[I3+PW_@VL%/3)*=i2ek?h3C.n"H<=a!;JL&77qtS57<h*f1MCH9BlQsD0P=I%D_P-iEcEj6@o%&Q:3:>K2fCuR6>]S1=^$&h=BTBKF?+S?G?7^R=$]>P:fq=PF\5V5AP?
$4E--,(A7ehU:2rm*G?
Suq@R3IT0McS&3(\'_0j$hbChH%OF[T@eH8dZQ8p>2.@mXU:9h'/&AOK*
[=uU:rH<3F*7qGS-;+3uRCI_;l88qQsDe;F26?"_X@V%?
8H!3`pGuT#^D/";T8OHNfBQQ""F]ruECcO@d7ne)P8S30h=@mLB7;cpDE+W!6@R<UO=u1)385FCa<&-s0G=5FdCjC2L2,e"-FA@*XC2R`V9l"3(<FnXC2/#B377g0D@Pq:T>#.M";aF5^DL,hMAnX,;F*Tc&2.^N)9MTML0kY3'G&Vad@oR(p8k!iDFC\NK0lf-D2/5EQ<d8mLGBbu'FAmKF2G$q?
F)=uNBhi4n3H6`C=a!)"8o[CF@;Jt36u=_m<EWF(D+/MLD/NHl;FP_)EB%Jr;D`95CiO-496W@+91="pC3!KFF(?
sb3(/'o1Gs/gG;qQKF^\ou7Q>!N@8/II@TclSF&GJOAl(s3Bi/G_77hN52KMo8FBV.5A4CW@8juHN5t6063-mN0;.k&G84urp2`#AJ7R:'MC3!!j<cqhhA85[QFB2%
[BQupeC1UCaCbo[>7s%%-7<)=&;L);E2cW.X75\+3G=YIuBl$IGF$t1q882aR8QSl$<buYL1j(`Q2HE^e<DRdXG'HkC=%IBiA9KY*3+R4n2fN\Q0m.;2Aook@<_+oTAQWG<:..cB;Ktc/Cj9Sj8Pj8*GYUh'1J<!qDe;R2=ZJ8p:deo<<CCRY:189]7S-O(:NBT49R8I;13crF0gf\17sIF'E`c"]
<Dtkl9M&5CBN%eq2eY!d96k,J:O."`Ci<!KB5W#i3Dr7hDDj@o2.gc)H>-q_8:"];H$)#6=&!.K6Y&qH;F<H>6uYY<:3:SDGW7Kg6q2A[
```

Избыточное количество слов в описании задания, связанных с "базой", намекает на использование кодирования типа base. Всего было 7 таких операций. Шеф, о котором идет речь в описании задания - это инструмент `https://gchq.github.io/CyberChef`.

![Dish from the chef · иллюстрация 1](assets/01.webp)

На данном ресурсе следует собрать **рецепт** из всех 7 ингредиентов (операций), которые имеются на платформе, для декодирования имеющейся последовательности. Осталось определится с тем, в каком порядке применялись операции и сколько их было. Для начала рассмотрим алфавиты Base-кодирований:

![Dish from the chef · иллюстрация 2](assets/02.webp)

Первой наиболее подходящей операцией является декодирование Base85, а не Base92 к примеру, несмотря на внушительный алфавит сообщения (так как в изначальном текстовом наборе отсутствуют некоторые символы, такие как `vxyz{|}` например, что сразу позволяет **отбросить Base92**, но при этом имеется символ `*`, которого нет ни в каком другом base-кодировании). Таким образом получаем следующий текст:

```text
9BQE4els7mDsLReCPns1XermtlPOFgazXcGDgQhnNY6F8jfmCi9YBqIndmeL1sxe7sBi8HhBr5DweRqopeVboRwARVgEuxIQve5esvPct7QgYLoNvv9ja48Rg02XjqS0Bk9jwNzIPILZpHDGgDqtbLULRcPBDOgBATwk3C8cjCTSQOSw8h2e4EkjQ7AIUdfXzt4AICsakNG03dwZkTRh2HLi0kSeBxW19kXcsJMcGgBExK7cNZ4XMhtaefhSO6HKRwXdmAmfdIEh08uWZGPyvJrBnmKp0CQVwcUGLLszlEJgVBYgG4T4AWhNjYX0mNXxEdkatlWc0M7a3E18T1p83JUIfFNmAtxmMcIXcGYtuhvNk76PInWp3a6FEIhSCdJ146Wow7h7n4BC8dJWbiwu8MSo7j9l9AxczXerRjmAGjHoExAF3hhiiqPM0gWjo0TTrq2TcOpbNtmO7oAIBmQdYZxpXYjct9xMwWSdWAGOPXfuuJTUeLScptrZdfUiNqJTwZqbbAFI0Onl8IpL1XDslgAnuDY1z74JJwo1cBagMFrTeDIGZ7mRzWBJGeRbQEGSkGSEHpUDofEKBp3Qbe3qyZH3yTxLmiz7ICVbht2GuZw2l95hGLvzIfwuXIqcEnlXpfRAbBHAZ3ojHOv2T2GAwDU2lyvy5ScutNyPjniHMkbAUeFv5hD0EILHb5YBZOCiSAPXnzd4fh7isy945ejXLNov1giYvpz7cTg0JEtttdYM1r5J5jAOVxy8wx56tSz86IVHsmWJiNe09q0GYvAEJqHvalVCDm3gUYXUmEsZmnXlREuPq8dCR4ntlqhwKw8dKEvHjrZCsd098DzW35qlw88BuagkF8fHaM1HbYZqsRFwfPFjiQesEIrh6sVltZFTdFsVJEMPAFzh8z7zQgvLHKUf73oOFAVNjrLuVuaodjeQtVKyhxDtjeUpl3flGtAdEqUNRyVW7UAiE5VAwHNFilLYsDvwHihlIWTcVlnO4u7O6VReUOvqvxQ7WHs5dv0S8dw97pon1ulSft4eVH0deXcONDLBRxIOlxgRIPmWxNIK3KyXofIGY934PDfuUDj4NaulFISyOrYMLz2v2xYv1Cj1GxDWrXLzUS8jLIU7hSRB7h3pKyfSOysXloLWgnzM9RDwn65t5foRzieJHzaKyu6EWMbxCdN1RC9NDpGtNttAx83bDFw8
```

Проводя аналогичные рассуждения получим следующий итоговый рецепт:

![Dish from the chef · иллюстрация 3](assets/03.webp)

Итоговый полученный текст:

```text
"Where's the lamb sauce?!" - Gordon Ramsay
Stop, eto ne tot serial
"Oguzok, gde flag?" - Viktor Barinov
DataCity{fr0m_b4s3_t0_b4s3_unt1l_th3_pl4t3_1s_cl34n_c00k1ng}
```
