# 薬剤資料
成人向け教育シミュレーションの学習資料です。PMDAの医療用医薬品の電子添文PDFを参照し、4項・6項を中心に、該当する制限や注意を抜粋・要約しています。確認に用いた版を以下に固定しています。現行版との自動同期や専門家の監修は行っていません。実際の診療や処方には使用できません。

- 用量欄は本演習の選択肢です。添付文書の全用量やガイドラインに基づく第一選択を表しません。換算が必要な薬は有効成分や力価を明示し、分割用量から1回量を示す場合があります。
- ERでの指示は1回の投与・開始のみです。間隔は添文の用法の参考情報で、反復は自動化しません。アレルギー、腎機能や検査の確認が必要な場合は初期値を保留します。この仕組みで禁忌、重複や相互作用の全ては判定できません。
- 治療選択肢を追加した循環器薬、止血薬、抗菌薬、抗ウイルス薬なども添文の一部を示す教材です。持続静注の開始速度、静注や吸入の1回量、体重当たりの1回量は別の単位です。薬物血中濃度の測定に基づく用量設計、腎障害や透析に応じた再計算、併用禁忌や投与速度の自動判定は行いません。
- 血液浄化用の製剤、抗凝固薬、輸液は名称の参照のみで、用量や速度の候補は演習用の選択肢です。高K血症のGI療法・心筋保護は該当製剤の国内適応外のため、固定用量は収載せず、専門科連携による演習上の実施または判断のみの記録を選べます。高血糖の緊急管理も個別設定が必要なため固定用量を収載していません。
- 版を確認するときは下記PDFと `src/drugs.ts` の適応、投与経路、1回量、間隔、制限、注意を照合します。PDFの取得時の SHA-256 を併記します。版が変わった場合には改めて内容の確認が必要です。

| 製剤 | 改訂・作成 | PMDA PDF | SHA-256 |
| --- | --- | --- | --- |
| ジアゼパム | 2026年2月改訂 | [581120_1124402A1057_1_05](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/581120_1124402A1057_1_05) | `45830e079b449f77be92ba814fa4847005f33ff57ee9ffb39815049db0510ed6` |
| アセトアミノフェン | 2026年8月改訂 | [172190_1141007F1063_5_07](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/172190_1141007F1063_5_07) | `c06732c0d8e9345c628141f65a1e0d31f60946f8215ce555788c69e2522dbd36` |
| アセトアミノフェン | 2026年8月改訂 | [470034_1141400A2020_1_07](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/470034_1141400A2020_1_07) | `412e920b94422f8e51e8d7eebcc0e9748d5a6f3287aade391329d998839ba922` |
| ロキソプロフェンナトリウム水和物 | 2025年3月改訂 | [430574_1149019C1149_1_13](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/430574_1149019C1149_1_13) | `554d2900cc784ef6a979f986aafc73ae11410470c6b5490ec672a88655718794` |
| ブチルスコポラミン臭化物 | 2026年5月改訂 | [460028_1242002F1381_1_05](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/460028_1242002F1381_1_05) | `ca22beab58736bee539002211f743e1d2af8d5c33ac54fdd31e0ae0a2f6f9c6d` |
| ブチルスコポラミン臭化物 | 2023年11月改訂 | [400186_1242401A1382_1_05](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/400186_1242401A1382_1_05) | `2277dbcdb6987cd33290117ffb9a25c79f5a16e5e15fa1a8cc1ee14173a0ddf9` |
| ドパミン塩酸塩 | 2026年3月改訂 | [470034_2119402P3030_2_03](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/470034_2119402P3030_2_03) | `769755ef158f4827537b440560bbb8db49eec387ac8c483fe0f85daa16ce855f` |
| フロセミド | 2026年4月改訂 | [780069_2139005F1052_1_07](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/780069_2139005F1052_1_07) | `14e67c3f13d3742a4ae33b6e490875f5bce6725a5abb972c00418b9770c9f35a` |
| フロセミド | 2026年4月改訂 | [780069_2139401A2137_1_22](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/780069_2139401A2137_1_22) | `42965b09e77b4526d34d7e449bbc76d3522e90cf1d60cb492ce1efaaa4239f6d` |
| ポリスチレンスルホン酸ナトリウム | 2023年12月改訂 | [480306_2190009A1048_1_07](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/480306_2190009A1048_1_07) | `5ae55b5e30bd6bb22b41fac8f9eda734395f42a2502e998c2c2678239aa47658` |
| ポリスチレンスルホン酸カルシウム | 2025年6月改訂 | [480199_2190016X1113_1_06](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/480199_2190016X1113_1_06) | `a4cd38ed6cc3495534d41e833f630e1efb0f005f76e020cfbddb6dcf2a1af58e` |
| ジルコニウムシクロケイ酸ナトリウム水和物 | 2025年10月改訂 | [670227_2190040B1020_1_05](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/670227_2190040B1020_1_05) | `8cdcd5c669943b83fb372d7b190af35003d0c053e6a8096a2e60eb98ffdca7bc` |
| サルブタモール硫酸塩 | 2025年12月改訂 | [340278_2254700G4037_1_12](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/340278_2254700G4037_1_12) | `3e6ac3944d78a47f16643fcba0d78b88a45cd8575626b6c9b4af019468777de0` |
| ファモチジン | 2026年9月改訂 | [171911_2325003B1022_2_05](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/171911_2325003B1022_2_05) | `a4aadaa646ac70ecac04bbb0e26694088d41c633b6966c1ba2486dc0cea8ede8` |
| ファモチジン | 2026年9月改訂 | [171911_2325401A1020_2_04](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/171911_2325401A1020_2_04) | `29bce58fa3396fc2aaec558924a341466c27d709778bee1ba7f1730e68105af7` |
| エソメプラゾールマグネシウム水和物 | 2026年7月改訂 | [670227_2329029D1027_1_09](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/670227_2329029D1027_1_09) | `2a7a90ceee8c30a3e9037263dc0f186b90a4e37dfdd4229ccbc10baf39948216` |
| オメプラゾールナトリウム | 2026年7月改訂 | [530169_2329403D1068_1_10](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530169_2329403D1068_1_10) | `1b44abc581e25b206d7e31f9dfde842dacc334f82abb9e482754d8d193002d11` |
| メトクロプラミド | 2026年8月改訂 | [460028_2399004C1107_1_05](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/460028_2399004C1107_1_05) | `0a2961e91b13476119793a2c88e9889ab97ddcbe15a7049078839c8dcd775e58` |
| ドンペリドン | 2026年8月改訂 | [230124_2399005F1027_1_21](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/230124_2399005F1027_1_21) | `c396a0831d3773659e133c6aa84eb41ce385712c45d4882004cbda8d996ebd86` |
| 塩酸メトクロプラミド | 2026年8月改訂 | [400186_2399401A1148_1_04](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/400186_2399401A1148_1_04) | `6e7df267c63385fc834772b5b62836d95566222636951d53c090644c8bd9727a` |
| アドレナリン | 2026年3月改訂 | [430574_2451400A1030_1_10](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/430574_2451400A1030_1_10) | `fd8b9b405c55f4b22b0f885f81ebec2250f8247f3edcdca8fb0c85a8aaff5345` |
| ノルアドレナリン | 2026年4月改訂 | [530258_2451401A1034_2_04](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530258_2451401A1034_2_04) | `c14f890efee633b5cd9fd7cdcc42cbf58153316642263fd5e00f1ebb84d2678c` |
| ヒドロコルチゾンコハク酸エステルナトリウム | 2026年3月改訂 | [672212_2452400D1084_3_08](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/672212_2452400D1084_3_08) | `7c18ec39306984be86489ad66ee39ed41a6227736a9c5a200c8dfbe37e869ec3` |
| プレドニゾロン | 2026年8月改訂 | [400061_2456001F1353_2_12](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/400061_2456001F1353_2_12) | `dd8d26df453b3cb30f2f4a9b5de0f683dacbf9e21b2ed71f5e856af03d23a591` |
| メチルプレドニゾロンコハク酸エステルナトリウム | 2026年3月改訂 | [672212_2456400D1067_3_06](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/672212_2456400D1067_3_06) | `91da51b49179c295c804dacf737c8d2f6ddc63a14489a8dab4b53911a32d759a` |
| インスリン　ヒト（遺伝子組換え） | 2025年3月改訂 | [530471_2492403A4051_1_20](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530471_2492403A4051_1_20) | `8053216ce3519d435228a911fb2deb2ed8d02d7c8a9b24173720650d661c7705` |
| グルコン酸カルシウム水和物 | 2026年4月改訂 | [530169_3213400A2047_2_04](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530169_3213400A2047_2_04) | `11a124124d5b3a104755f7c15fbfc736604220b26cfde6f061ad03b10533ebb5` |
| Ｌ－アスパラギン酸カリウム | 2025年4月作成 | [530100_3229005B1038_3_01](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530100_3229005B1038_3_01) | `f761290165f58986ec69c17e18f0dca12f54505e6f5adb06584feafbc8139cf5` |
| ブドウ糖 | 2025年1月改訂 | [180079_3231401A1094_1_19](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/180079_3231401A1094_1_19) | `4e9c438f43cf6f3a384efbffc68bac23f172f8fe7883e6cee1e74fcee20f9314` |
| アスピリン | 2026年12月改訂 | [480235_3399007H1080_1_13](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/480235_3399007H1080_1_13) | `866a68cebd31768a5e4d19539a6b8ac512df3b05b147437a350583d2a3cac965` |
| ジフェンヒドラミン塩酸塩 | 2023年2月改訂 | [530113_4411400A1033_1_04](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530113_4411400A1033_1_04) | `ab0f0ba57037070abe518e4b2b2b048837a6f5813f65aa9963d94158ca224836` |
| フェキソフェナジン塩酸塩 | 2024年5月改訂 | [780069_4490023F1024_1_25](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/780069_4490023F1024_1_25) | `b9b12662c72bddec847737980d784d8475b297f3f380b34f29c1599941500ce0` |
| オロパタジン塩酸塩 | 2025年11月改訂 | [530113_4490025D1022_2_01](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530113_4490025D1022_2_01) | `f124cebfd349740b804f7acf1c551120bca759d874e382ebc7e6b4bfb0f2c253` |
| アモキシシリン水和物 | 2025年5月改訂 | [400278_6131001C1260_1_06](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/400278_6131001C1260_1_06) | `d1ac51441e7362b84209bc5c859d2130e5d7107fcd64db8a1ee9732c8622c658` |
| セファゾリンナトリウム水和物 | 2026年9月改訂 | [530169_6132401D1061_2_10](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530169_6132401D1061_2_10) | `96ac6d225cdf1c5fda78596a9fb76e951954aebe5b74b7accbc7347d3c6d0126` |
| セフメタゾールナトリウム | 2022年10月改訂 | [530258_6132408F1021_3_03](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530258_6132408F1021_3_03) | `70b2ddd46fae77c440fe00c1470ef47f26d7b723c2a9988b4835ef73477514b1` |
| セフトリアキソンナトリウム水和物 | 2026年6月改訂 | [530169_6132419F1127_1_12](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530169_6132419F1127_1_12) | `0e1207da7201ab8ee8385ece67ac95d5abbb90fc6379352b1c00874953a48f3b` |
| セフェピム塩酸塩水和物 | 2024年2月改訂 | [270428_6132425D1032_1_07](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/270428_6132425D1032_1_07) | `ce4499a3b6b84d635e47c87c58bef4bb58de2e8230a81a9a2ebfe4c1a95e8a19` |
| メロペネム水和物 | 2025年9月改訂 | [300119_6139400D1084_1_16](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/300119_6139400D1084_1_16) | `23f028391291c6a72d3e31eec6e1dc4db3b6c47525bd678628f3ec5ba26337e6` |
| アンピシリンナトリウム・スルバクタムナトリウム | 2025年9月改訂 | [780009_6139504F1065_1_19](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/780009_6139504F1065_1_19) | `db9c14a7dd0ae989ec6c312eedd143452c8e983444a1ee4c351a59bb375d1134` |
| タゾバクタム・ピペラシリン水和物 | 2023年2月改訂 | [400107_6139505G1022_1_12](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/400107_6139505G1022_1_12) | `dd0f7bceac34c1f417282e97603a44fbce35aeeb411e1912962c8ddd8738a807` |
| アジスロマイシン水和物 | 2023年12月改訂 | [300119_6149004F1125_1_10](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/300119_6149004F1125_1_10) | `1ac5e8614ce6388d64b697ba0f631297fb9402cf8af065a2e00816b4faa687fd` |
| レボフロキサシン水和物 | 2023年3月改訂 | [430574_6241013C2024_1_24](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/430574_6241013C2024_1_24) | `6ab557b44ccf5b93be98c9958476c4b98211c4a2f9ded4568578702da9380c2d` |
| 生理食塩液 | 2026年8月改訂 | [180079_3311401A2026_1_14](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/180079_3311401A2026_1_14) | `821fdd9948c086b2cda980d6c994cd5c0f0be09fb138c06c071736686add470e` |
| 乳酸リンゲル液 | 2023年4月改訂 | [470034_3319534A4160_1_08](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/470034_3319534A4160_1_08) | `db34d29e0167d24edad8dafd474f2b123a623e3c11f2466a0e153d39aa0b55ce` |
| 酢酸リンゲル液 | 2025年12月改訂 | [650014_3319557A2060_4_02](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/650014_3319557A2060_4_02) | `08aca3cde551afd3481a8664c45fbd2eb3666a1a92bc3fef66cfb3c0982f55d1` |
| 人工透析液 | 2026年9月作成 | [530100_3410546G1026_1_01](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530100_3410546G1026_1_01) | `9abf5fa20ad0b3387b7cfe4ad868794b3383ba4264d6da47a95759a0663c0d0e` |
| 人工透析液 | 2026年10月改訂 | [670156_3410540A1026_1_13](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/670156_3410540A1026_1_13) | `358cc23f2be94ae50a6990ab03beb0a72a1ebc67d5ae022e3e130cd55df6e7b4` |
| 人工透析液 | 2026年10月改訂 | [670156_3410542A1025_1_08](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/670156_3410542A1025_1_08) | `deb722c6887adbb2b8e18badf29696e1d89d2baec3d3fa19da2ad0f500a59fc7` |
| 人工透析液 | 2026年4月改訂 | [830001_3410535A1025_4_01](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/830001_3410535A1025_4_01) | `6218f3d4ea6993c88660bcdc8641dfe25a8d9d67c4f9293b152ce66a1933b522` |
| ヘパリンナトリウム | 2024年7月改訂 | [180079_3334402G8042_1_10](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/180079_3334402G8042_1_10) | `ba57e4305dab23b8fd981fa585dcb30425ef398ea719a9cd3c43723c475ac79f` |
| ナファモスタットメシル酸塩 | 2025年4月改訂 | [530169_3999407D1181_2_09](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530169_3999407D1181_2_09) | `f4d1574786e39c07d1ddbfdc7a13921bca4e44d1440f8616729c05c7fb948ab7` |
| ニトログリセリン | 2023年8月改訂 | [530191_2171018K1039_1_10](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/530191_2171018K1039_1_10) | `21853d1af57a2d8655d2e4baffb83c1329343698ab4d0011fe9bd6de838e7971` |
| アムロジピンベシル酸塩 | 2026年5月改訂 | [671450_2171022F1029_4_07](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/671450_2171022F1029_4_07) | `3e75ed381a9474bf00fd5f59f39be34628118abf968803b8fa1f03b157a2697a` |
| ニカルジピン塩酸塩 | 2026年10月改訂 | [171911_2149400A1027_2_04](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/171911_2149400A1027_2_04) | `700e789687d92bd49b6063b71db8c0f3a74d14fabe72ce107e88dc01bf10f850` |
| ベラパミル塩酸塩 | 2025年2月改訂 | [170033_2129402A1040_1_12](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/170033_2129402A1040_1_12) | `54e39e319aacf9106f4b940331e1422bc6df3ab6a328b6f163fc26642a7b7a07` |
| アトロピン硫酸塩水和物 | 2023年12月改訂 | [470034_1242406G1035_1_09](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/470034_1242406G1035_1_09) | `3044214987cfc2927759f0db06cb15fa2d173888b0aa47b88d946e92419fe910` |
| クロピドグレル硫酸塩 | 2023年1月改訂 | [780069_3399008F1025_1_31](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/780069_3399008F1025_1_31) | `1cb18ed38de1a58edff348a2608644decfcd2e9a799c3f133852d5d1a7c37cb7` |
| セファレキシン | 2023年4月改訂 | [672173_6132002M2183_3_03](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/672173_6132002M2183_3_03) | `00c8a500e034df68ff567ff3c5d4da5f0e0356c89ef7fabd41876da0900c8cea` |
| アンピシリンナトリウム | 2023年5月改訂 | [780009_6131400D1078_1_09](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/780009_6131400D1078_1_09) | `6cae7e2b9f11285ae9e1dd7d7d4bf043fb39157eff888b6d08e979504467781e` |
| クリンダマイシンリン酸エステル | 2026年2月改訂 | [300119_6112401A1135_1_10](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/300119_6112401A1135_1_10) | `a0eea6c05740a5bccd3dbc2000b2c4abcc1870c7cb5c41ba2127bff65e83a127` |
| バンコマイシン塩酸塩 | 2026年4月改訂 | [180024_6113400A1200_1_04](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/180024_6113400A1200_1_04) | `b7a99c0135d997b9da49e228de75f06c47b6b7c9018d9cfa9574ddf3bce610d4` |
| ミノサイクリン塩酸塩 | 2026年6月改訂 | [672212_6152005F1052_3_07](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/672212_6152005F1052_3_07) | `45b4d844ac8ea3450303fc15eb6402f7443f631a9027e02d15f0e74475373290` |
| プロカテロール塩酸塩水和物 | 2019年10月改訂 | [180078_2259704G9033_1_09](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/180078_2259704G9033_1_09) | `4d4a8911118246c2bc44d3fc8a621ee010d43820013e36eb03115f92c038cebb` |
| イプラトロピウム臭化物水和物 | 2020年9月改訂 | [470310_2259702G2021_2_09](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/470310_2259702G2021_2_09) | `6c770de2a9821950cca8557654585dccd7858fc2f00b32bc583c9d916a1355ec` |
| オセルタミビルリン酸塩 | 2024年10月改訂 | [450045_6250021M1027_1_40](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/450045_6250021M1027_1_40) | `817ce9c65bcbe2037ad1b134dd11c6163ae67e008ebd21680e0871955a4f268f` |
| バラシクロビル塩酸塩 | 2026年2月改訂 | [340278_6250019F1020_1_22](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/340278_6250019F1020_1_22) | `31f345ca12d9bb3765c162a7a37046b5bb30b7b5237c7aacf17cc8c6af208e82` |
| センノシド | 2024年7月改訂 | [480866_2354003F2316_2_08](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/480866_2354003F2316_2_08) | `16ba1901f839f465284252c3fa1b3141709042593dfd17d592fe6df8b119d7cf` |
| レバミピド | 2024年4月改訂 | [180078_2329021F1102_1_01](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/180078_2329021F1102_1_01) | `e5eabead06a77e77588a94ba9a002a041da79423a69f8167253a00b64057c7e8` |
| イブプロフェン | 2024年10月改訂 | [200022_1149001D1160_1_12](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/200022_1149001D1160_1_12) | `6563483930b35127829905b74d86e42ba597ace985902922b2f30181a36ae2fe` |
| ジクロフェナクナトリウム | 2024年10月改訂 | [300242_1147700J1057_2_17](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/300242_1147700J1057_2_17) | `94601c65891bc5b1769842df29044ccec2a89e2cdcfbff114bfa187abce9bef8` |
| リザトリプタン安息香酸塩 | 2024年7月改訂 | [181615_2160006F1026_4_01](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/181615_2160006F1026_4_01) | `c9d4e1dea03bea0786d4556e9717b1092d36ea69cceaa2ef33cde76442b58d55` |
| チアミン塩化物塩酸塩 | 2023年6月改訂 | [460028_3121400A2230_1_05](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/460028_3121400A2230_1_05) | `e4c14e145f5e626b7f96de21cfcb6f01eaefadfd86649c08990c196159743838` |
| グルカゴン | 2024年12月改訂 | [252200_2492700R1022_2_05](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/252200_2492700R1022_2_05) | `901481f323ac516e64309de89ad62f55978d0a09ef2373e4cefdd17fb3f6d1c9` |
| ブロムヘキシン塩酸塩 | 2023年11月改訂 | [480235_2234001F1371_1_02](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/480235_2234001F1371_1_02) | `c028bfbb242b182163c641383b50dffbcec376cbf204a942c4c463920b704094` |
| デキストロメトルファン臭化水素酸塩水和物 | 2022年6月改訂 | [343018_2223001B1210_2_04](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/343018_2223001B1210_2_04) | `2e4baa98303edb05932002f9cd9c193332e72ccfcf7992fddc6ef65dae87a549` |
| レベチラセタム | 2024年4月改訂 | [820110_1139402A1025_1_15](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/820110_1139402A1025_1_15) | `b01d51f2e763462d494e488bb6942da38814e8662e3d6f9551425db3c1d55d8f` |
| トラネキサム酸 | 2023年1月改訂 | [430574_3327002B1027_2_07](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/430574_3327002B1027_2_07) | `c12a5a7a6f81eb94c3daca3c6ca45a979538d7e926c7aef0a7732e4de654ff1d` |
| アシクロビル | 2023年8月改訂 | [270173_6250401F1236_1_08](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/270173_6250401F1236_1_08) | `9aa2f63fdca216f24f526c5cd835be9e2cea91198c7d695402cc546600874e37` |
| モサプリドクエン酸塩水和物 | 2026年8月改訂 | [400093_2399010B1034_1_14](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/400093_2399010B1034_1_14) | `95be871ed92e10046259649f4c993e6194ec17f6fb9fa18d8efa3b4412c27d14` |
| エピナスチン塩酸塩 | 2025年4月改訂 | [650168_4490014F1025_1_13](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/650168_4490014F1025_1_13) | `e9edbd0620ba52e8384e9fb8fcd353faa77984ff4bed4c4270d05d546663eeb9` |
| Ｌ－カルボシステイン | 2024年5月改訂 | [231099_2233002F1174_2_03](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/231099_2233002F1174_2_03) | `dfa0c605301aba3e7371f7c7037ef723113e19730abc68c1c0adf94be5078667` |
| 酸化マグネシウム | 2026年9月改訂 | [731040_2344009F1035_7_06](https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/731040_2344009F1035_7_06) | `3db33f55a8b4de51bbb1beabbe8264957301dad74e4d0bcefd0db15ae96a0b70` |
