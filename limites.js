"use strict";

/* =====================================================
   GO PLAY — LIMITES DE USO
   - 10 análises diárias por resgate de login (cores + duplos dividem o saldo)
   - Zerou o saldo do dia → espera 1h30 → +5
   - Zerou de novo       → espera 2h   → +5
   - Total do dia: 20. Depois disso, só no dia seguinte.
   - Códigos bônus: +5, +10, +25, aleatório de 1 a 10 ou de 1 a 25 (uso único)
   - Código ilimitado: análises sem limite por 30 dias (tipo U30)
===================================================== */

(() => {

    /* ---------- CONFIGURAÇÃO (ajuste aqui) ---------- */

    const MIN = 60 * 1000;

    // MODO TESTE: abra o painel com  ?teste=SENHA  no final do endereço.
    // Tira a espera dos botões e encurta as liberações (10s e 15s).
    // Usa um saldo separado, então não mexe no saldo real.
    const TEST_HASH = "1e3ws6lkfpl";
    const TEST = hashCode(
        (new URLSearchParams(location.search).get("teste") || "").toUpperCase()
    ) === TEST_HASH;

    window.GOPlayTest = TEST;

    const CFG = {
        baseDaily: 0,
        dailyLoginReward: 10,
        // Cada item é uma liberação extra, na ordem em que acontecem.
        // O tempo começa a contar quando o saldo do dia chega a zero.
        refills: [
            { amount: 5, waitMs: TEST ? 10 * 1000 : 90 * MIN },   // 1h30 (teste: 10s)
            { amount: 5, waitMs: TEST ? 15 * 1000 : 120 * MIN }   // 2h   (teste: 15s)
        ],
        randomBonus: { min: 1, max: 10 },
        randomBonus25: { min: 1, max: 25 },
        unlimitedDays: 30,         // duração do código ilimitado
        codesEnabled: true,        // resgate de códigos liberado
        whatsapp: "5538997425368",
        storageKey: TEST ? "goplay_limits_v1_teste" : "goplay_limits_v1",
        maxWrongCodes: 5,          // tentativas erradas seguidas
        lockMs: 60 * 1000          // bloqueio após errar
    };

    // Códigos bônus guardados como hash (não aparecem em texto no site).
    // 5 = +5 · 10 = +10 · 25 = +25 · R = aleatório de 1 a 10 · R25 = aleatório de 1 a 25
    // U30 = ilimitado por 30 dias · ZERO = encerra ilimitado e zera o saldo local
    const CODES = {
        // INF = análises ilimitadas sem data de validade (código do dono)
        "18pvsr92hqa": "INF",
        // Código pessoal de reset: encerra o U30 e zera as cotas deste aparelho.
        "3tveuz15ym": "ZERO",
        // U30 = análises ilimitadas por 30 dias a partir do resgate
        "lkq190l74g": "U30",
        "jnlb33v3fd": "U30",
        "1hgzxpjvl4j": "U30",
        "11penhj4wlh": "U30",
        "19xbs1qr8d8": "U30",
        "insd8tv1ps": "U30",
        "110pxlhvjgr": "U30",
        "ubl6ob2cz7": "U30",
        "fqyu0p8k0l": "U30",
        "242ay9iwszh": "U30",
        "v75k9oe5j3": "U30",
        "2c4a6pwt7u6": "U30",
        "1nkwnc07ff2": "U30",
        "1qab5dgytjo": "U30",
        "o18bxp5yrp": "U30",
        "cwpcxfeask": "5",
        "gun01afguk": "5",
        "n06tn7jz92": "5",
        "zid2ny47ro": "5",
        "2cxx1e4hbpw": "5",
        "2gd1v2lodbz": "5",
        "1rw8ebj2u1r": "5",
        "1tp6dew6qo4": "5",
        "ejblpgwvhj": "5",
        "11ylbvttyui": "5",
        "erips94eq1": "5",
        "1vbm3dy6qj5": "5",
        "itpse9381u": "5",
        "15cpv9m1s8": "5",
        "21v8bi1y7p8": "5",
        "fsidobwypy": "5",
        "1dnrntz0r5l": "5",
        "1ss191ps9mb": "5",
        "1k77qcqla71": "5",
        "mp9mzfh8j4": "5",
        "pppyvk8l0h": "5",
        "2a1mwtvs1s7": "5",
        "1j7tfsq0mht": "5",
        "1bdv6wvl4ve": "5",
        "g8dpxajny0": "5",
        "28wds49qsqc": "5",
        "2f9flf48y2b": "5",
        "yh8tqmw3ak": "5",
        "2exjpttqzh1": "5",
        "l4b9uair8q": "5",
        "nv94r2n6bs": "5",
        "2e0pc3tmtkq": "5",
        "22xv48bt758": "5",
        "d6iks1uqrm": "5",
        "20lhg2ozseq": "5",
        "idwpzih3jy": "5",
        "28lby8sjbns": "5",
        "e0v86jqey3": "5",
        "27igg9al3io": "5",
        "lp3mq7qv3w": "5",
        "90f9fcm57n": "5",
        "sa1seqm42g": "5",
        "6qw617a5e2": "5",
        "1i9bercrr6x": "5",
        "1owx9muel72": "5",
        "1z57gtmh0p7": "5",
        "28t8jpnx2fe": "5",
        "25oikcmzwyy": "5",
        "uwrg32yupd": "5",
        "u7gkh9xdf4": "5",
        "167njjrd2e7": "10",
        "9pdd5p8hxh": "10",
        "nm51duef2t": "10",
        "1rqxvh0ie30": "10",
        "1yavqf1rlv5": "10",
        "28uo2myestw": "10",
        "23aet6twokz": "10",
        "1i9ac1vhc9n": "10",
        "1u88qy5hw8u": "10",
        "2fyeb3i9821": "10",
        "5dun3oqe9a": "10",
        "1ih9bskbri9": "10",
        "12gcslct583": "10",
        "1jy3al6oe25": "10",
        "1wq3lxrn9hc": "10",
        "1vwopt0tstv": "10",
        "c9hdm00izu": "10",
        "2exm0chw4lx": "10",
        "4f56crdytj": "10",
        "ww74z87m7p": "10",
        "1xtk9xm5d9e": "10",
        "1wdys7y8cf9": "10",
        "1vfqryt26x": "10",
        "3bhoyvtvoa": "10",
        "2u5grvh3j0": "10",
        "wm8eztajue": "10",
        "20o7sjwe2ap": "10",
        "1bp5pib6fty": "10",
        "r7khtrafy6": "10",
        "1880crgr4nn": "10",
        "136c6kx0g2h": "10",
        "1fyb2ibtzjr": "10",
        "1kzjwudtlui": "10",
        "xbdmn7z6wm": "10",
        "2cx8xgpyy02": "10",
        "15zzpa4ny7m": "10",
        "2bc1ov5jx9z": "10",
        "1po8862mg5r": "10",
        "2ebkez8qizi": "10",
        "1ae59po6goo": "10",
        "gb9wigke1k": "10",
        "25wda2hvqoh": "10",
        "1bgejv4w6sd": "10",
        "2a2ixof68n1": "10",
        "2cdd7ivl3zr": "10",
        "1kxqv2x2zlt": "10",
        "28kplpb0sjd": "10",
        "1qxqiieyzie": "10",
        "og1uqbvort": "10",
        "x2rt1ewn7q": "10",
        "26bt7f9vsvq": "R",
        "19ngk9vh517": "R",
        "2bmvhe4gunt": "R",
        "tt9hept2d9": "R",
        "psestzk4n0": "R",
        "26mbzsjt1cd": "R",
        "1k2wzw003so": "R",
        "24uodmk4svg": "R",
        "17ym5s4k7o": "R",
        "16mltvuul33": "R",
        "b0p40x1l2u": "R",
        "z2mr2re9xz": "R",
        "5crz6xndb5": "R",
        "29bub8roefk": "R",
        "1r2yxyyp3o1": "R",
        "m7i98bm88w": "R",
        "2c306e0jsht": "R",
        "1kpz4vl6l7w": "R",
        "1bsesm9hisw": "R",
        "4p1q3ool1r": "R",
        "22augjillks": "R",
        "xyz5vq91nf": "R",
        "ybykru3ikr": "R",
        "20mx9602ob9": "R",
        "asixfzr2tf": "R",
        "1zets3byka4": "R",
        "1aduamwh5g3": "R",
        "1fsz3y8wxo4": "R",
        "23zr1rhvpc": "R",
        "ib1ldfl9a1": "R",
        "l50tx9ooxr": "R",
        "1vjq16veuo2": "R",
        "15t37sxpqw5": "R",
        "1gh09tft1ic": "R",
        "j88q2it6gi": "R",
        "2aqj4r5ljg": "R",
        "29o5hhjdz8o": "R",
        "775ftus9on": "R",
        "n28im3mxle": "R",
        "c2k4bqw7h4": "R",
        "25safrx8wh1": "R",
        "1wdid5gx41g": "R",
        "23zar89in0t": "R",
        "2fgju8od8gw": "R",
        "rpd88d6wvc": "R",
        "2f807l6w3lm": "R",
        "myjung2i7s": "R",
        "1elwqvwksbf": "R",
        "11j2hdkl4du": "R",
        "1ffva2kvl6d": "R",
        // 50 códigos — +10 análises
        "1e7prwmkjuv": "10",
        "1t1oi1jkc48": "10",
        "tyc1of7txv": "10",
        "18wpxqzqhne": "10",
        "6ndqt9ggha": "10",
        "iijp18a0u2": "10",
        "ntj43jpbs5": "10",
        "tzqwz4mnpj": "10",
        "16f3or808ta": "10",
        "ntkjfjtt0o": "10",
        "1gqtuenjk5s": "10",
        "1manr6gfpb8": "10",
        "ves05ruc4o": "10",
        "28bnri47398": "10",
        "27jzbxdpkvf": "10",
        "2cgh028f1cl": "10",
        "151lsfoj76z": "10",
        "w8mukdm5gy": "10",
        "14haitcb8yv": "10",
        "1winn8amrm": "10",
        "huvhj150w4": "10",
        "2djqaa50ioa": "10",
        "1qohhu9szk7": "10",
        "1mrof56wbr7": "10",
        "1upskju5p1w": "10",
        "27yy7et3awg": "10",
        "j18rwmevox": "10",
        "2ca4aa6ujw5": "10",
        "4pygf8iesy": "10",
        "1i4t8xn04lq": "10",
        "2dv40dsok42": "10",
        "1astfetdim0": "10",
        "qrmmicd80t": "10",
        "25cmjtpbo88": "10",
        "28evjbu3el8": "10",
        "o0h1cyzlz5": "10",
        "cx4zzp7tq8": "10",
        "n6cdfvvqtv": "10",
        "1bgkahoj8mb": "10",
        "3uxigmchq3": "10",
        "1ozz2w3axcv": "10",
        "1r6awyzq6ei": "10",
        "nub9u4xse5": "10",
        "mk0geibeuq": "10",
        "1eapde0jz0e": "10",
        "2cx8lkwc4qa": "10",
        "1pxvwavh2sy": "10",
        "r890tu2c23": "10",
        "c2x133cel3": "10",
        "vt1a65kls4": "10",

        // 50 códigos — +25 análises
        "7vvshyhfo7": "25",
        "pe8azfwkmh": "25",
        "np952a9ff3": "25",
        "1j0l6uq56m9": "25",
        "2e6caw778bf": "25",
        "2993a5tjb8j": "25",
        "105gdgocrpr": "25",
        "2eipvnvf8hb": "25",
        "21inm97g4ja": "25",
        "t4z760fwx5": "25",
        "17jwxp07ts1": "25",
        "a4dj0wn4ov": "25",
        "3mxkc9lwt1": "25",
        "b1hnolgp5m": "25",
        "i9s30l0e1": "25",
        "1elrh79eo4t": "25",
        "1ps11hq29d0": "25",
        "929llfmi6q": "25",
        "2aqdtndv5p2": "25",
        "3t44ejj8rt": "25",
        "50chfiecqu": "25",
        "28wqo0x81ez": "25",
        "2f09xnjx8bo": "25",
        "ks5wlz48j4": "25",
        "2c4mg7w49ak": "25",
        "l692qs17yb": "25",
        "nhonzj0j8": "25",
        "278craqzazt": "25",
        "prbs7xy3qb": "25",
        "4a5daje3k": "25",
        "1nj0l0rqlkk": "25",
        "ykf08gthrw": "25",
        "4ywd1c1m93": "25",
        "17liy1ngas6": "25",
        "1lqrg6rfgr1": "25",
        "nabo5hdyxp": "25",
        "4ookynk0l7": "25",
        "10e445wvizz": "25",
        "1p6j3nbmd0w": "25",
        "1omeaeuji9k": "25",
        "7ocdf3pvy2": "25",
        "2a37tfk3kk5": "25",
        "10oxz93vnoh": "25",
        "1lud63kfpcv": "25",
        "1pj7o49ewv2": "25",
        "1z6fz88g89a": "25",
        "1ep9u77rdv6": "25",
        "107uw8bqb90": "25",
        "1xbj94wh5dq": "25",
        "25pv6mf8bsx": "25",

        // 50 códigos — bônus aleatório de 1 a 25 análises
        "1xa5tlcx6u7": "R25",
        "djuai38gui": "R25",
        "ay2j1v89ad": "R25",
        "24d7jj2wq7i": "R25",
        "1zb2wamjg8h": "R25",
        "14c6q83hut1": "R25",
        "1a6z8hlasv1": "R25",
        "1yl6wzzsgp4": "R25",
        "29y2e12lmup": "R25",
        "1kbwhs9eux9": "R25",
        "19vllipcgph": "R25",
        "25afvyknq8t": "R25",
        "15aiqucqp5o": "R25",
        "15ff1crpp1i": "R25",
        "ry6wh5h6zn": "R25",
        "5oirbf0y7b": "R25",
        "260u7yih0e1": "R25",
        "uy9oksp6tc": "R25",
        "29xphry65bv": "R25",
        "ggfrqpozgh": "R25",
        "12de7skiz3m": "R25",
        "agnsoro8c9": "R25",
        "1a85ohaom6j": "R25",
        "2282auc26vs": "R25",
        "25e4x0yrglz": "R25",
        "26vo5vg61fo": "R25",
        "pq0io5e6t3": "R25",
        "162mohb79zh": "R25",
        "mz1t0vpphs": "R25",
        "ghhgoqva73": "R25",
        "2fbhh6myb0w": "R25",
        "2abqwyyipz7": "R25",
        "ftw1sfrjac": "R25",
        "21ogdw2xlva": "R25",
        "17bpd9pdsa6": "R25",
        "qlg6k0cv8r": "R25",
        "1a0slgy3fmz": "R25",
        "1q2unl6yv3r": "R25",
        "1qwqmmcoejo": "R25",
        "1x9lt1x9ic4": "R25",
        "su6xnjvph7": "R25",
        "18dmel0bvdm": "R25",
        "1bjssn8lf85": "R25",
        "13dpmq26s8k": "R25",
        "20t6rcsk2y": "R25",
        "fp3338prji": "R25",
        "158bfauvqsa": "R25",
        "14soaf6cc3i": "R25",
        "1tapko9rx2e": "R25",
        "fbi8r2cmtp": "R25",

        // 10 códigos — análises ilimitadas por 30 dias
        "80hm90o2x6": "U30",
        "1bnzzk7ulgr": "U30",
        "1o5bd0g87aj": "U30",
        "26dchuy708d": "U30",
        "2epjck9zlc": "U30",
        "1oqnsm6k77r": "U30",
        "60v1g5k3k2": "U30",
        "4l47pnuzpz": "U30",
        "1w1qnn0v46l": "U30",
        "zfrz6gvee9": "U30",
        // 50 códigos novos — +10 análises
        "24n4qtslf0d": "10",
        "hg6rwnpcbi": "10",
        "1rm76zsccm3": "10",
        "zz2g4ocipa": "10",
        "1j17tg6wkpb": "10",
        "2f4aw1rbr9j": "10",
        "1e6hnia1o6v": "10",
        "12qgc3fz3am": "10",
        "e47s8q12hu": "10",
        "1xp41mg0pwq": "10",
        "hhmnrodb3h": "10",
        "8lle6rizn9": "10",
        "1yl8p0vqohe": "10",
        "9swmo1uix9": "10",
        "7ux7zj1ogp": "10",
        "9mq1mx3ly3": "10",
        "lcy22jrekn": "10",
        "20rz9jkpi8f": "10",
        "1he50w0ovdk": "10",
        "l0kl89j2m5": "10",
        "1ebxhou8tbf": "10",
        "1gug5ivp6ej": "10",
        "244ngm6vd2e": "10",
        "189n6bqnklr": "10",
        "19x42qf5x3b": "10",
        "5e63lgw1ax": "10",
        "2ga7du1nf3z": "10",
        "xknkz9ehny": "10",
        "23gyb5vggqe": "10",
        "f86rfhr8iv": "10",
        "1lfrgqr46ki": "10",
        "jijq1v9h7c": "10",
        "rb4vw68gm2": "10",
        "lzbhyq3wm4": "10",
        "iiw4f9jtkp": "10",
        "1y2xuxthqof": "10",
        "ig2249l638": "10",
        "1q8acj996ap": "10",
        "1kh3pja90wq": "10",
        "8t9sv78otr": "10",
        "1wadfni4tbo": "10",
        "yej3ipc79a": "10",
        "a6kmk39scp": "10",
        "21v067mgzut": "10",
        "1795v8o1tnb": "10",
        "1aq0nn4yt8i": "10",
        "ktx908j198": "10",
        "1ktwgf5a98w": "10",
        "i409slo6jn": "10",
        "1ekst2bs19v": "10",

        // 50 códigos novos — +25 análises
        "xfdqbndufe": "25",
        "nwfqq6radu": "25",
        "1j4pxor0i42": "25",
        "153ikqf3pz3": "25",
        "z2umjdnqap": "25",
        "h28cscga9o": "25",
        "15ioc6prg1x": "25",
        "2ao9r48m4re": "25",
        "1lglholki5l": "25",
        "77s4z40ict": "25",
        "w3yzwvczsf": "25",
        "294v6n3y0b0": "25",
        "15nhcee2ell": "25",
        "yume4a7bpv": "25",
        "1dnqvfi3qtz": "25",
        "k8c59bpr9a": "25",
        "mfmxjw6j9v": "25",
        "293ncprtp96": "25",
        "l9e8yuysf9": "25",
        "ehz8h2jc92": "25",
        "14cma0zj187": "25",
        "20j5isiznlv": "25",
        "1ae4fb7427u": "25",
        "1zbz3k6gm78": "25",
        "8dvuudaw38": "25",
        "xfc0m1yf9w": "25",
        "1q3wwdfenyd": "25",
        "7drj63o4a0": "25",
        "1ioao7nyyjh": "25",
        "2btfskgps0i": "25",
        "1d0bmglcno8": "25",
        "1wss8yq63cd": "25",
        "qe56rup4yi": "25",
        "zwnjoponf5": "25",
        "1wl490e1h9w": "25",
        "pk3l2pm3qy": "25",
        "26xk0jfc1y2": "25",
        "euonu4lj2l": "25",
        "hhe8awj6jy": "25",
        "1np2ablu6gv": "25",
        "20n8a40nm8r": "25",
        "23ykpdk1yj": "25",
        "2b8c6516zte": "25",
        "2fcmr7459gm": "25",
        "1h1sc2l5ttj": "25",
        "70ha9xwdg3": "25",
        "1dp6nlztb4s": "25",
        "1lya18praja": "25",
        "21jzw0vvan9": "25",
        "21rvkf6yjc": "25",

        // 50 códigos novos — bônus aleatório de 1 a 25 análises
        "4040dabtlz": "R25",
        "1mxfgsgfax0": "R25",
        "5otn7e1sxt": "R25",
        "2c82wgl5bku": "R25",
        "rsfz70t048": "R25",
        "2ca2qnldny4": "R25",
        "1vt0f29sfic": "R25",
        "54n7ge9h8h": "R25",
        "1uoguohdxhh": "R25",
        "g4m1md4739": "R25",
        "10b7f4c1at4": "R25",
        "1zqml7x5ho0": "R25",
        "1tqqzm0wzg3": "R25",
        "1myyozpf4vy": "R25",
        "1ikeeej5csi": "R25",
        "20pdya8f6tv": "R25",
        "it3g9lko8c": "R25",
        "wm68oqe9qw": "R25",
        "13nqtolpxz5": "R25",
        "ephuupra4d": "R25",
        "1914txg34dm": "R25",
        "1ygshv9wsnh": "R25",
        "1k9h0edev10": "R25",
        "1n9exx9njkk": "R25",
        "2bmgcctnmbp": "R25",
        "2bxhzc4as3u": "R25",
        "1r962nlsmsa": "R25",
        "16h2b68kjgg": "R25",
        "g6ik6q8jn4": "R25",
        "u6a8g9qsc4": "R25",
        "yn6sgygud0": "R25",
        "2b2jttpkimt": "R25",
        "jtz45tl6zd": "R25",
        "1tgtczv776m": "R25",
        "2g8dbd0rw2p": "R25",
        "28ezchz3fts": "R25",
        "1wghrac1a5t": "R25",
        "299z60i70kf": "R25",
        "21t625j9aqt": "R25",
        "1oje884e8zj": "R25",
        "27zvwb9pm8d": "R25",
        "8rkb39f2mr": "R25",
        "a7qw3ryyvd": "R25",
        "1fpw22hsl9m": "R25",
        "1rritfwsymr": "R25",
        "aqt8saxcv9": "R25",
        "1xnqebh53qv": "R25",
        "cnqwngx0zp": "R25",
        "1z0eif0mse": "R25",
        "2xvh9yxb9y": "R25",

        // 15 códigos novos — análises ilimitadas por 30 dias
        "wp7wudac62": "U30",
        "10n0mdw343e": "U30",
        "2406h7xoa0g": "U30",
        "25tyjdjxtj4": "U30",
        "44c5jjcctg": "U30",
        "1dh8ldq6u91": "U30",
        "1kucwjhe0lk": "U30",
        "xwvn3fmcik": "U30",
        "19upo3jocn8": "U30",
        "58u43dgl29": "U30",
        "1qrrgkdgb93": "U30",
        "18q2h0h1tjk": "U30",
        "f6575zxvfo": "U30",
        "1xs90p7hz4y": "U30",
        "1s2ccnf2kdc": "U30",

};

    const TOTAL_DAILY = CFG.baseDaily + CFG.dailyLoginReward + CFG.refills.reduce((s, r) => s + r.amount, 0);

    /* ---------- Utilidades ---------- */

    const $ = id => document.getElementById(id);
    const pad = n => String(n).padStart(2, "0");

    function dayKey(ms = Date.now()) {
        const d = new Date(ms);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    function nextMidnight() {
        const d = new Date();
        d.setHours(24, 0, 0, 0);
        return d.getTime();
    }

    function formatCountdown(ms) {
        const total = Math.max(0, Math.ceil(ms / 1000));
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        return `${pad(h)}:${pad(m)}:${pad(s)}`;
    }

    function randomBetween(min, max) {
        try {
            const buf = new Uint32Array(1);
            crypto.getRandomValues(buf);
            return min + (buf[0] % (max - min + 1));
        } catch {
            return min + Math.floor(Math.random() * (max - min + 1));
        }
    }

    // Hash de 53 bits (síncrono, funciona em qualquer contexto)
    function hashCode(str) {
        let h1 = 0xdeadbeef ^ 7, h2 = 0x41c6ce57 ^ 7;
        for (let i = 0; i < str.length; i++) {
            const c = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 2654435761);
            h2 = Math.imul(h2 ^ c, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
    }

    /* ---------- Estado salvo no navegador ---------- */

    function freshDay() {
        return {
            day: dayKey(),
            balance: CFG.baseDaily,   // saldo do dia (base + liberações)
            stage: 0,                 // quantas liberações extras já vieram
            nextRefillAt: 0           // quando chega a próxima (0 = nada agendado)
        };
    }

    function defaultState() {
        return {
            ...freshDay(),
            bonus: 0,
            dailyLoginProfiles: {},
            used: [],
            wrong: 0,
            lockedUntil: 0,
            unlimitedUntil: 0,
            unlimitedForever: false
        };
    }

    function load() {
        try {
            const saved = JSON.parse(localStorage.getItem(CFG.storageKey));
            if (!saved || typeof saved !== "object") return defaultState();

            const hasDailyLoginProfiles = Object.prototype.hasOwnProperty.call(saved, "dailyLoginProfiles");
            const s = { ...defaultState(), ...saved };
            s.balance = Math.max(0, Math.min(TOTAL_DAILY, Number(s.balance) || 0));
            s.stage = Math.max(0, Math.min(CFG.refills.length, Number(s.stage) || 0));
            s.bonus = Math.max(0, Math.floor(Number(s.bonus) || 0));
            s.nextRefillAt = Number(s.nextRefillAt) || 0;
            s.unlimitedUntil = Math.max(0, Math.min(Number(s.unlimitedUntil) || 0, Date.now() + 365 * 24 * 60 * MIN));
            s.used = Array.isArray(s.used) ? s.used.filter(x => typeof x === "string") : [];

            const rawProfiles = s.dailyLoginProfiles;
            s.dailyLoginProfiles = {};
            if (rawProfiles && typeof rawProfiles === "object" && !Array.isArray(rawProfiles)) {
                for (const [key, profile] of Object.entries(rawProfiles)) {
                    if (!key.startsWith("user:") || !profile || typeof profile !== "object") continue;
                    const claimDates = Array.isArray(profile.claimDates)
                        ? [...new Set(profile.claimDates.filter(date => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)))]
                        : [];
                    s.dailyLoginProfiles[key] = {
                        totalLogins: Math.max(0, Math.floor(Number(profile.totalLogins) || 0)),
                        lastClaimDate: typeof profile.lastClaimDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(profile.lastClaimDate)
                            ? profile.lastClaimDate : "",
                        streak: Math.max(0, Math.floor(Number(profile.streak) || 0)),
                        claimDates,
                        rewardBalance: Math.max(0, Math.floor(Number(profile.rewardBalance) || 0))
                    };
                }
            }

            // Migra uma única vez o saldo diário antigo para bônus, sem apagar entradas já liberadas.
            if (!hasDailyLoginProfiles) {
                if (s.day === dayKey()) s.bonus += s.balance;
                s.balance = 0;
                try { localStorage.setItem(CFG.storageKey, JSON.stringify(s)); } catch {}
            }
            return s;
        } catch {
            return defaultState();
        }
    }

    function save() {
        try {
            localStorage.setItem(CFG.storageKey, JSON.stringify(state));
        } catch (error) {
            console.error("Erro ao salvar limites:", error);
        }
        if (activeWalletUserId && !TEST) {
            saveWalletScoped(activeWalletUserId, state);
        }
    }

    let unownedWalletRaw = null;
    try { unownedWalletRaw = localStorage.getItem(CFG.storageKey); } catch (_) {}
    let state = load();
    let lastRefillNotice = 0;
    let superPending = false;   // mostra a mensagem especial do código ilimitado
    const WALLET_ACCOUNT_PREFIX = `${CFG.storageKey}__user__`;
    const WALLET_OWNER_KEY = `${CFG.storageKey}_owner_v1`;
    const WALLET_LEGACY_BACKUP_KEY = `${CFG.storageKey}_unowned_backup_v1`;
    let activeWalletUserId = null;
    let walletGeneration = 0;
    let walletCloudReady = false;
    let walletActivationUserId = null;
    let walletActivationPromise = null;
    let walletMutationInFlight = false;

    function walletScopedKey(userId) { return `${WALLET_ACCOUNT_PREFIX}${userId}`; }
    function cleanWalletForUser(value, userId) {
        const input = value && typeof value === "object" && !Array.isArray(value) ? value : {};
        const cleaned = { ...defaultState(), ...input };
        const ownKey = `user:auth:${userId}`;
        const profile = input.dailyLoginProfiles?.[ownKey];
        cleaned.dailyLoginProfiles = profile ? { [ownKey]: profile } : {};
        cleaned.balance = Math.max(0, Math.min(TOTAL_DAILY, Number(cleaned.balance) || 0));
        cleaned.bonus = Math.max(0, Math.floor(Number(cleaned.bonus) || 0));
        cleaned.used = Array.isArray(cleaned.used) ? [...new Set(cleaned.used.filter(item => typeof item === "string"))] : [];
        cleaned.wrong = Math.max(0, Math.floor(Number(cleaned.wrong) || 0));
        cleaned.lockedUntil = Math.max(0, Number(cleaned.lockedUntil) || 0);
        cleaned.unlimitedUntil = Math.max(0, Number(cleaned.unlimitedUntil) || 0);
        cleaned.unlimitedForever = cleaned.unlimitedForever === true;
        return cleaned;
    }
    function comparableWallet(value, userId) {
        const cleaned = cleanWalletForUser(value, userId);
        delete cleaned._walletUpdatedAt;
        delete cleaned._walletUpdatedBy;
        return cleaned;
    }
    function hasWalletValue(value) {
        return Boolean(value && (Number(value.balance) || Number(value.bonus) || value.used?.length || value.unlimitedForever || Number(value.unlimitedUntil) || Object.keys(value.dailyLoginProfiles || {}).length));
    }
    function saveWalletScoped(userId, value) {
        try { localStorage.setItem(walletScopedKey(userId), JSON.stringify({ ...cleanWalletForUser(value, userId), _walletUpdatedAt: Date.now(), _walletUpdatedBy: userId })); return true; }
        catch (_) { return false; }
    }
    function activateWalletAccount(userId) {
        const nextUserId = userId || null;
        if (walletActivationPromise && walletActivationUserId === nextUserId) return walletActivationPromise;
        const generation = ++walletGeneration;
        if (TEST) return Promise.resolve(true);
        if (activeWalletUserId && activeWalletUserId !== nextUserId) saveWalletScoped(activeWalletUserId, state);
        activeWalletUserId = nextUserId;
        walletCloudReady = false;
        walletActivationUserId = nextUserId;
        if (!nextUserId) {
            walletActivationPromise = Promise.resolve(false);
            return walletActivationPromise;
        }

        const activation = (async () => {
            const ownKey = walletScopedKey(nextUserId);
            let local = null;
            let localRaw = null;
            try {
                localRaw = localStorage.getItem(ownKey);
                if (localRaw) local = cleanWalletForUser(JSON.parse(localRaw), nextUserId);
            } catch (_) {}
            const priorOwner = (() => { try { return localStorage.getItem(WALLET_OWNER_KEY); } catch (_) { return null; } })();

            try {
                const sync = window.GOPlayCloudSync;
                if (!sync || sync.getUserId() !== nextUserId) throw new Error("Sessão da conta ainda não está pronta.");
                const loaded = await sync.loadDocument("wallet");
                if (generation !== walletGeneration || activeWalletUserId !== nextUserId) return false;
                if (loaded?.error) throw loaded.error;
                if (loaded?.userId !== nextUserId) throw new Error("A conta mudou durante a carga dos créditos.");

                const remoteWallet = loaded.document?.wallet?.value;
                let wallet = remoteWallet && typeof remoteWallet === "object"
                    ? remoteWallet
                    : null;
                if (!wallet) {
                    let legacy = null;
                    if (!priorOwner && !local && hasWalletValue(state)) {
                        try {
                            const raw = unownedWalletRaw || localStorage.getItem(CFG.storageKey);
                            if (raw && !localStorage.getItem(WALLET_LEGACY_BACKUP_KEY)) {
                                localStorage.setItem(WALLET_LEGACY_BACKUP_KEY, raw);
                            }
                            const candidate = JSON.parse(localStorage.getItem(WALLET_LEGACY_BACKUP_KEY) || raw || "null");
                            if (hasWalletValue(candidate) && window.confirm("Há créditos/códigos antigos neste navegador sem vínculo verificável com uma conta. Deseja associá-los a esta conta? Se cancelar, o arquivo original ficará preservado e não será misturado.")) {
                                legacy = cleanWalletForUser(candidate, nextUserId);
                            }
                        } catch (_) {}
                    }
                    const initialWallet = local || legacy || null;
                    const bootstrapped = await sync.walletBootstrap(initialWallet, nextUserId);
                    if (generation !== walletGeneration || activeWalletUserId !== nextUserId) return false;
                    wallet = bootstrapped?.wallet;
                }
                if (wallet && local && hasWalletValue(local) &&
                    JSON.stringify(comparableWallet(local, nextUserId)) !== JSON.stringify(comparableWallet(wallet, nextUserId))) {
                    const backupKey = `${ownKey}_precloud_conflict_${Date.now()}`;
                    try {
                        if (!localStorage.getItem(backupKey)) localStorage.setItem(backupKey, localRaw);
                    } catch (_) {
                        throw new Error("O cache local difere da carteira remota e não pôde ser preservado; o cache ativo não será substituído.");
                    }
                    console.warn("Uma cópia local divergente da carteira foi preservada separadamente; ela não foi mesclada para evitar duplicação de créditos.");
                }
                if (!wallet || typeof wallet !== "object" || Array.isArray(wallet)) {
                    throw new Error("A carteira remota não possui um formato válido; nenhum saldo foi sobrescrito.");
                }
                state = cleanWalletForUser(wallet, nextUserId);
                walletCloudReady = true;
                try { localStorage.setItem(WALLET_OWNER_KEY, nextUserId); } catch (_) {}
                try { localStorage.setItem(CFG.storageKey, JSON.stringify(state)); } catch (_) {}
                saveWalletScoped(nextUserId, state);
                render();
                return true;
            } catch (error) {
                if (generation === walletGeneration) {
                    walletCloudReady = false;
                    console.warn("Não foi possível confirmar a carteira na nuvem:", error);
                    render();
                }
                return false;
            }
        })();
        walletActivationPromise = activation.finally(() => {
            if (walletActivationPromise === activation || walletActivationUserId === nextUserId) {
                walletActivationPromise = null;
            }
        });
        return walletActivationPromise;
    }


    /* ---------- Regras ---------- */

    function rollDay() {
        if (state.day === dayKey()) return false;
        // Novo dia: o saldo diário volta ao início; bônus e códigos usados ficam.
        state = { ...state, ...freshDay() };
        return true;
    }

    function scheduleRefillIfNeeded() {
        const profile = getDailyProfile();
        if (profile.lastClaimDate !== dayKey() || profile.rewardBalance > 0 || state.balance > 0 || state.nextRefillAt) return;
        const next = CFG.refills[state.stage];
        if (next) state.nextRefillAt = Date.now() + next.waitMs;
    }

    function applyDueRefill(now = Date.now()) {
        if (!state.nextRefillAt) return false;

        const next = CFG.refills[state.stage];
        if (!next) { state.nextRefillAt = 0; return false; }

        // Evita prazo absurdo (dado corrompido ou relógio alterado)
        if (state.nextRefillAt > now + next.waitMs) {
            state.nextRefillAt = now + next.waitMs;
        }

        if (now < state.nextRefillAt) return false;

        state.balance += next.amount;
        state.stage += 1;
        state.nextRefillAt = 0;
        lastRefillNotice = next.amount;
        return true;
    }

    function isUnlimited() {
        return state.unlimitedForever === true || state.unlimitedUntil > Date.now();
    }

    function remainingTotal() {
        return isUnlimited() ? Infinity : state.balance + state.bonus + getDailyProfile().rewardBalance;
    }

    function remainingText() {
        return isUnlimited() ? "ilimitadas" : String(remainingTotal());
    }

    function formatDate(ms) {
        const d = new Date(ms);
        return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    }

    function currentUsername() {
        try {
            const session = JSON.parse(localStorage.getItem("goplay_session") || "{}");
            return String(session.username || "").trim();
        } catch {
            return "";
        }
    }

    function currentAccountId() {
        if (activeWalletUserId) return activeWalletUserId;
        try {
            const session = JSON.parse(localStorage.getItem("goplay_session") || "{}");
            return String(session.userId || "").trim();
        } catch {
            return "";
        }
    }

    function dailyProfileKey(username = currentUsername()) {
        const accountId = currentAccountId();
        if (accountId) return `user:auth:${accountId}`;
        const normalized = String(username || "").trim().toLowerCase() || "visitante";
        return `user:${normalized}`;
    }

    function emptyDailyProfile() {
        return { totalLogins: 0, lastClaimDate: "", streak: 0, claimDates: [], rewardBalance: 0 };
    }

    function getDailyProfile(username = currentUsername()) {
        const key = dailyProfileKey(username);
        if (!state.dailyLoginProfiles[key]) state.dailyLoginProfiles[key] = emptyDailyProfile();
        return state.dailyLoginProfiles[key];
    }

    function getDailyLoginStatus(username = currentUsername()) {
        const normalized = String(username || "").trim().toLowerCase();
        if (!normalized) return { requiresLogin: true, claimedToday: false, canClaim: false };
        const profile = getDailyProfile(normalized);
        const today = dayKey();
        const yesterdayDate = new Date();
        yesterdayDate.setDate(yesterdayDate.getDate() - 1);
        const yesterday = dayKey(yesterdayDate.getTime());
        return {
            requiresLogin: false,
            claimedToday: profile.lastClaimDate === today,
            canClaim: profile.lastClaimDate !== today,
            totalLogins: profile.totalLogins,
            lastClaimDate: profile.lastClaimDate,
            currentStreak: profile.lastClaimDate === today || profile.lastClaimDate === yesterday ? profile.streak : 0,
            rewardBalance: profile.rewardBalance,
            claimDates: [...profile.claimDates],
            rewardAmount: CFG.dailyLoginReward
        };
    }

    function releasedToday() {
        const profile = getDailyProfile();
        let total = profile.lastClaimDate === dayKey() ? CFG.dailyLoginReward : CFG.baseDaily;
        for (let i = 0; i < state.stage; i++) total += CFG.refills[i].amount;
        return total;
    }

    function isFinalStage() {
        return state.stage >= CFG.refills.length && state.balance === 0;
    }

    let walletUnavailableMessage = "Conecte-se à internet para confirmar sua carteira. Nenhum crédito será debitado sem confirmação do servidor.";

    function showWalletUnavailable(message = null) {
        walletUnavailableMessage = message || "Conecte-se à internet para confirmar sua carteira. Nenhum crédito será debitado sem confirmação do servidor.";
        openModal("offline");
    }

    function walletPendingKey(userId) { return `${CFG.storageKey}__wallet_pending__${userId}`; }
    function walletOperationId() {
        try { return crypto.randomUUID(); }
        catch (_) { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`; }
    }

    function applyWalletResponse(response, userId) {
        if (activeWalletUserId !== userId || window.GOPlayCloudSync?.getUserId() !== userId) {
            throw new Error("A conta mudou durante a operação de carteira.");
        }
        if (!response?.wallet || typeof response.wallet !== "object" || Array.isArray(response.wallet)) {
            throw new Error("A resposta da carteira não contém um saldo válido.");
        }
        const nextState = cleanWalletForUser(response.wallet, userId);
        const changed = JSON.stringify(cleanWalletForUser(state, userId)) !== JSON.stringify(nextState);
        state = nextState;
        walletCloudReady = true;
        if (changed) save();
        render();
        window.dispatchEvent(new CustomEvent("goplay:wallet-updated", { detail: { userId } }));
    }

    async function ensureWalletCloudReady() {
        if (TEST) return true;
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            showWalletUnavailable();
            return false;
        }
        const sync = window.GOPlayCloudSync;
        if (!sync) {
            showWalletUnavailable("Não foi possível conectar à carteira GO PLAY. Atualize a página quando estiver online; nenhum crédito foi alterado.");
            return false;
        }
        const authenticatedId = await sync.ready().catch(() => null);
        if (!authenticatedId) {
            showWalletUnavailable("Entre na sua conta GO PLAY e conecte-se à internet para confirmar os créditos. Nenhum saldo local sem proprietário foi associado.");
            return false;
        }
        if (activeWalletUserId !== authenticatedId || !walletCloudReady) {
            const activated = await activateWalletAccount(authenticatedId);
            if (!activated || !walletCloudReady) {
                showWalletUnavailable();
                return false;
            }
        }
        return true;
    }

    async function refreshWalletFromServer() {
        if (TEST) { sync(); return true; }
        if (!(await ensureWalletCloudReady())) return false;
        const userId = activeWalletUserId;
        try {
            const response = await window.GOPlayCloudSync.walletApply(null, "refresh", {}, null, userId);
            applyWalletResponse(response, userId);
            return true;
        } catch (error) {
            console.warn("Não foi possível atualizar os créditos da carteira:", error);
            showWalletUnavailable();
            return false;
        }
    }

    async function performWalletOperation(action, payload) {
        if (!(await ensureWalletCloudReady())) return { ok: false, reason: "unavailable" };
        if (walletMutationInFlight) {
            showWalletUnavailable("Já existe uma operação de créditos aguardando confirmação. Aguarde alguns segundos e tente novamente.");
            return { ok: false, reason: "pending" };
        }
        const userId = activeWalletUserId;
        const key = walletPendingKey(userId);
        const payloadText = JSON.stringify(payload || {});
        let pending = null;
        try { pending = JSON.parse(sessionStorage.getItem(key) || "null"); } catch (_) {}
        if (pending && (pending.action !== action || pending.payloadText !== payloadText)) {
            showWalletUnavailable("Uma ação anterior ainda aguarda confirmação. Repita primeiro essa mesma ação para verificar o resultado, sem duplicar créditos.");
            return { ok: false, reason: "pending_mismatch" };
        }
        if (!pending) {
            pending = { id: walletOperationId(), action, payload: payload || {}, payloadText };
            try { sessionStorage.setItem(key, JSON.stringify(pending)); }
            catch (_) {
                showWalletUnavailable("O navegador não conseguiu guardar a confirmação segura desta operação. Libere o armazenamento local e tente novamente.");
                return { ok: false, reason: "storage_unavailable" };
            }
        }

        walletMutationInFlight = true;
        try {
            const response = await window.GOPlayCloudSync.walletApply(
                pending.id, action, pending.payload, null, userId
            );
            const result = response?.result;
            applyWalletResponse(response, userId);
            try { sessionStorage.removeItem(key); } catch (_) {}
            return result && typeof result === "object" ? result : { ok: false, reason: "invalid_response" };
        } catch (error) {
            console.warn("Operação de créditos sem confirmação; será repetida com a mesma chave para evitar duplicidade:", error);
            showWalletUnavailable("Não foi possível confirmar o resultado da operação. Seus créditos locais foram preservados; reconecte-se e repita a mesma ação para verificar sem duplicar.");
            return { ok: false, reason: "uncertain" };
        } finally {
            walletMutationInFlight = false;
        }
    }

    function consumeLocal(amount = 1, purpose = "Análise") {
        sync();

        // Plano ilimitado ativo: não desconta nada do saldo
        if (isUnlimited()) return true;

        const cost = Math.max(1, Math.floor(Number(amount) || 1));
        if (remainingTotal() < cost) {
            openModal("need", { amount: cost, purpose });
            return false;
        }

        const profile = getDailyProfile();
        let left = cost;
        const fromDaily = Math.min(state.balance, left);
        state.balance -= fromDaily;
        left -= fromDaily;
        const fromLogin = Math.min(profile.rewardBalance, left);
        profile.rewardBalance -= fromLogin;
        left -= fromLogin;
        state.bonus = Math.max(0, state.bonus - left);

        scheduleRefillIfNeeded();
        save();
        render();
        return true;
    }

    async function consume(amount = 1, purpose = "Análise") {
        if (TEST) return consumeLocal(amount, purpose);
        const cost = Math.max(1, Math.floor(Number(amount) || 1));
        const result = await performWalletOperation("consume", { amount: cost });
        if (result.ok) return true;
        if (result.reason === "insufficient") openModal("need", { amount: cost, purpose });
        return false;
    }

    async function requireBalance(amount, purpose = "Agentes de IA") {
        if (TEST) return requireBalanceLocal(amount, purpose);
        const minimum = Math.max(1, Math.floor(Number(amount) || 1));
        if (!(await refreshWalletFromServer())) return false;
        if (remainingTotal() >= minimum) return true;
        openModal("need", { amount: minimum, purpose, threshold: true });
        return false;
    }

    function requireBalanceLocal(amount, purpose = "Agentes de IA") {
        sync();
        const minimum = Math.max(1, Math.floor(Number(amount) || 1));
        if (remainingTotal() >= minimum) return true;
        openModal("need", { amount: minimum, purpose, threshold: true });
        return false;
    }

    // Atualiza o estado com base no relógio (virada do dia e liberações)
    function sync() {
        let changed = rollDay();
        if (applyDueRefill()) changed = true;
        scheduleRefillIfNeeded();
        if (changed) save();
        return changed;
    }

    function claimDailyLoginLocal(username) {
        const normalized = String(username || "").trim().toLowerCase();
        if (!normalized) return { ok: false, message: "Entre na sua conta para pegar o login diário." };
        sync();
        const profile = getDailyProfile(normalized);
        const today = dayKey();
        if (profile.lastClaimDate === today) {
            return { ok: false, alreadyClaimed: true, message: "Você já pegou seu login de hoje. Volte amanhã!" };
        }
        const yesterdayDate = new Date();
        yesterdayDate.setDate(yesterdayDate.getDate() - 1);
        const yesterday = dayKey(yesterdayDate.getTime());
        profile.streak = profile.lastClaimDate === yesterday ? profile.streak + 1 : 1;
        profile.totalLogins += 1;
        profile.lastClaimDate = today;
        profile.claimDates.push(today);
        profile.rewardBalance += CFG.dailyLoginReward;
        scheduleRefillIfNeeded();
        save();
        render();
        return { ok: true, amount: CFG.dailyLoginReward, message: `Login diário resgatado: +${CFG.dailyLoginReward} entradas!` };
    }

    async function claimDailyLogin(username) {
        if (TEST) return claimDailyLoginLocal(username);
        const normalized = String(username || "").trim().toLowerCase();
        if (!normalized) return { ok: false, message: "Entre na sua conta para pegar o login diário." };
        if (!(await ensureWalletCloudReady())) {
            return { ok: false, message: "Conecte-se à internet para confirmar o login diário. Nenhum crédito foi alterado." };
        }
        const result = await performWalletOperation("claim_daily", {});
        if (result.ok) {
            return { ok: true, amount: CFG.dailyLoginReward, message: `Login diário resgatado: +${CFG.dailyLoginReward} entradas!` };
        }
        if (result.reason === "already_claimed") {
            return { ok: false, alreadyClaimed: true, message: "Você já pegou seu login de hoje. Volte amanhã!" };
        }
        if (result.reason === "uncertain" || result.reason === "pending" || result.reason === "pending_mismatch") {
            return { ok: false, message: "Aguarde a confirmação da conexão e repita a mesma ação para verificar o resultado." };
        }
        return { ok: false, message: "Não foi possível confirmar o login diário. Tente novamente quando a conexão estiver estável." };
    }

    /* ---------- Códigos bônus ---------- */

    function redeemLocal(raw) {
        sync();

        if (Date.now() < state.lockedUntil) {
            const secs = Math.ceil((state.lockedUntil - Date.now()) / 1000);
            return { ok: false, message: `Muitas tentativas. Tente novamente em ${secs}s.` };
        }

        const clean = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

        if (clean.length !== 12) {
            return { ok: false, message: "Digite o código completo (12 caracteres)." };
        }

        const hash = hashCode(clean);
        const type = CODES[hash];

        if (!type) {
            state.wrong += 1;
            if (state.wrong >= CFG.maxWrongCodes) {
                state.wrong = 0;
                state.lockedUntil = Date.now() + CFG.lockMs;
            }
            save();
            return { ok: false, message: "Código inválido. Confira os caracteres e tente de novo." };
        }

        // O código INF pode ser digitado de novo (por exemplo, depois de um reset).
        if (state.used.includes(hash) && type !== "INF") {
            return { ok: false, message: "Este código já foi utilizado." };
        }

        if (type === "ZERO") {
            state.unlimitedUntil = 0;
            state.unlimitedForever = false;
            state.balance = 0;
            state.bonus = 0;
            state.stage = CFG.refills.length;
            state.nextRefillAt = 0;
            const profile = getDailyProfile();
            profile.rewardBalance = 0;
            profile.lastClaimDate = dayKey();
            state.used.push(hash);
            state.wrong = 0;
            superPending = false;
            save();
            render();
            return {
                ok: true,
                zero: true,
                amount: 0,
                message: "Saldo zerado e plano ilimitado encerrado neste aparelho."
            };
        }

        if (type === "INF") {
            state.unlimitedForever = true;
            state.wrong = 0;
            save();
            render();
            superPending = true;
            return { ok: true, amount: Infinity, super: true, message: "👑 Acesso ilimitado ativado!" };
        }

        if (type === "U30") {
            const base = Math.max(Date.now(), state.unlimitedUntil);
            state.unlimitedUntil = base + CFG.unlimitedDays * 24 * 60 * MIN;
            state.used.push(hash);
            state.wrong = 0;
            save();
            render();
            superPending = true;
            return {
                ok: true,
                amount: Infinity,
                super: true,
                message: "👑 Super código ativado!"
            };
        }

        const amount =
            type === "5"   ? 5  :
            type === "10"  ? 10 :
            type === "25"  ? 25 :
            type === "R25" ? randomBetween(CFG.randomBonus25.min, CFG.randomBonus25.max) :
            randomBetween(CFG.randomBonus.min, CFG.randomBonus.max);

        state.bonus += amount;
        state.used.push(hash);
        state.wrong = 0;
        save();
        render();

        return {
            ok: true,
            amount,
            message: `Código aplicado! ${amount} ${amount === 1 ? "análise adicionada" : "análises adicionadas"}.`
        };
    }

    async function redeem(raw) {
        if (TEST) return redeemLocal(raw);
        const clean = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (clean.length !== 12) return { ok: false, message: "Digite o código completo (12 caracteres)." };
        if (!(await ensureWalletCloudReady())) {
            return { ok: false, message: "Conecte-se à internet para validar o código. Ele não foi resgatado nem consumido." };
        }
        const result = await performWalletOperation("redeem", { codeHash: hashCode(clean) });
        if (result.ok && result.super) {
            superPending = true;
            render();
            return { ok: true, amount: Infinity, super: true, zero: false,
                message: state.unlimitedForever ? "👑 Acesso ilimitado ativado!" : "👑 Super código ativado!" };
        }
        if (result.ok && result.zero) {
            superPending = false;
            return { ok: true, zero: true, amount: 0, message: "Saldo zerado e plano ilimitado encerrado nesta conta." };
        }
        if (result.ok) {
            return { ok: true, amount: Number(result.amount) || 0,
                message: `Código aplicado! ${Number(result.amount) || 0} ${Number(result.amount) === 1 ? "análise adicionada" : "análises adicionadas"}.` };
        }
        if (result.reason === "already_used") return { ok: false, message: "Este código já foi utilizado nesta conta." };
        if (result.reason === "locked") return { ok: false, message: `Muitas tentativas. Tente novamente em ${Math.max(1, Number(result.seconds) || 1)}s.` };
        if (result.reason === "invalid_code") return { ok: false, message: "Código inválido. Confira os caracteres e tente de novo." };
        if (result.reason === "uncertain" || result.reason === "pending" || result.reason === "pending_mismatch") {
            return { ok: false, message: "Não foi possível confirmar. Reconecte-se e repita este mesmo código; o resgate usa a mesma chave para não duplicar." };
        }
        return { ok: false, message: "Não foi possível confirmar o código. Tente novamente quando a conexão estiver estável." };
    }

    /* ---------- Barra de status ---------- */

    function render() {
        const bar = $("limitBar");
        if (!bar) return;

        const unlimited = isUnlimited();
        const remaining = remainingTotal();
        const released = releasedToday();
        const dailyProfile = getDailyProfile();
        const countEl = $("limitCount");
        const labelEl = $("limitLabel");
        const bonusEl = $("limitBonus");
        const statusEl = $("limitStatus");
        const fillEl = $("limitFill");
        const meterEl = $("limitMeter");

        if (unlimited) {
            const days = Math.ceil((state.unlimitedUntil - Date.now()) / (24 * 60 * MIN));
            bar.dataset.state = "ok";
            if (countEl) countEl.textContent = "∞";
            if (labelEl) labelEl.textContent = "análises ilimitadas";
            if (bonusEl) bonusEl.hidden = true;
            if (fillEl) fillEl.style.width = "100%";
            if (meterEl) {
                meterEl.setAttribute("aria-valuemax", "100");
                meterEl.setAttribute("aria-valuenow", "100");
            }
            if (statusEl) statusEl.textContent =
                state.unlimitedForever ? "Plano ilimitado sem validade" :
                `Plano ilimitado até ${formatDate(state.unlimitedUntil)} (${days} ${days === 1 ? "dia" : "dias"})`;
            renderModal();
            return;
        }

        const empty = remaining <= 0;
        const low = !empty && remaining <= 3;

        bar.dataset.state = empty ? "empty" : low ? "low" : "ok";

        if (countEl) countEl.textContent = String(remaining);
        if (labelEl) {
            const savedEntries = state.bonus + dailyProfile.rewardBalance;
            labelEl.textContent = savedEntries > 0
                ? (remaining === 1 ? "análise disponível" : "análises disponíveis")
                : (remaining === 1 ? "análise restante hoje" : "análises restantes hoje");
        }

        if (bonusEl) {
            const savedEntries = state.bonus + dailyProfile.rewardBalance;
            bonusEl.hidden = savedEntries <= 0;
            bonusEl.textContent = `inclui ${savedEntries} de bônus e login diário`;
        }

        if (fillEl) {
            const totalReleased = Math.max(released, state.balance + dailyProfile.rewardBalance) + state.bonus;
            const pct = empty ? 0 : Math.min(100, (remaining / Math.max(1, totalReleased)) * 100);
            fillEl.style.width = `${pct}%`;
        }
        if (meterEl) {
            const totalReleased = Math.max(released, state.balance + dailyProfile.rewardBalance) + state.bonus;
            meterEl.setAttribute("aria-valuemax", String(Math.max(1, totalReleased)));
            meterEl.setAttribute("aria-valuenow", String(remaining));
        }

        if (statusEl) {
            if (empty && state.nextRefillAt) {
                const next = CFG.refills[state.stage];
                statusEl.textContent =
                    `+${next.amount} análises em ${formatCountdown(state.nextRefillAt - Date.now())}`;
            } else if (empty) {
                statusEl.textContent = dailyProfile.lastClaimDate === dayKey()
                    ? "Pegue mais 10 entradas amanhã"
                    : `Resgate seu login diário para receber +${CFG.dailyLoginReward}`;
            } else if (state.nextRefillAt) {
                statusEl.textContent = "";
            } else {
                statusEl.textContent = `${released} liberadas hoje`;
            }
        }

        renderModal();
    }

    /* ---------- Modal ---------- */

    let modalMode = "limit";
    let insufficientRequest = null;
    let lastFocus = null;

    function renderModal() {
        const modal = $("limitModal");
        if (!modal || modal.hidden) return;

        if (superPending) { setModalState("super"); return; }

        const remaining = remainingTotal();

        if (modalMode === "need") {
            setModalState(remaining >= insufficientRequest.amount ? "released" : "need");
            return;
        }
        if (modalMode === "offline") { setModalState("offline"); return; }

        // Se o saldo voltou enquanto o aviso estava aberto, avisa e libera
        if (modalMode === "limit" && remaining > 0) {
            setModalState("released");
            return;
        }

        if (modalMode === "limit") setModalState("blocked");
        else setModalState("redeem");
    }

    function setModalState(kind) {
        const title = $("limitTitle");
        const text = $("limitText");
        const clock = $("limitClock");
        const clockLabel = $("limitClockLabel");
        const progress = $("limitProgress");
        const modal = $("limitModal");
        const card = modal.querySelector(".limit-card");

        card.dataset.kind = kind;
        clock.hidden = kind !== "blocked";
        progress.hidden = kind === "redeem";

        if (kind === "super") {
            title.textContent = "👑 Você chegou ao nível máximo!";
            text.textContent = state.unlimitedForever
                ? "Análises ilimitadas, sem data de validade." :
                `Você desbloqueou um SUPER CÓDIGO. Análises ilimitadas por ${CFG.unlimitedDays} dias, ` +
                `até ${formatDate(state.unlimitedUntil)}. Sem limite diário, sem espera. Aproveite!`;
            progress.hidden = false;
            progress.textContent = "∞ análises liberadas";
            return;
        }

        if (kind === "released") {
            title.textContent = insufficientRequest?.threshold ? "Saldo mínimo atendido" : "Análises liberadas";
            text.textContent = insufficientRequest?.threshold
                ? `O saldo mínimo para ${insufficientRequest.purpose} foi atingido. Você já pode ativar os agentes.`
                : isUnlimited()
                ? "Seu plano ilimitado está ativo. Pode continuar."
                : lastRefillNotice
                ? `Você recebeu +${lastRefillNotice} análises. Pode continuar.`
                : "Você já pode gerar novas análises.";
            progress.textContent = isUnlimited() ? "Análises ilimitadas ativas" : `${remainingTotal()} disponíveis agora`;
            return;
        }

        if (kind === "redeem") {
            title.textContent = "Resgatar código bônus";
            text.textContent = "Digite o código que você recebeu no WhatsApp para somar análises ao seu saldo.";
            return;
        }

        if (kind === "offline") {
            title.textContent = "Confirmação de créditos indisponível";
            text.textContent = walletUnavailableMessage;
            progress.hidden = false;
            progress.textContent = "Saldo e códigos permanecem preservados até a confirmação online.";
            return;
        }

        if (kind === "need") {
            const needed = insufficientRequest?.amount || 1;
            const available = remainingTotal();
            const shortfall = Math.max(0, needed - available);
            if (insufficientRequest?.threshold) {
                title.textContent = "Saldo mínimo necessário para ativar";
                text.textContent = `Para ativar ${insufficientRequest.purpose}, é necessário manter pelo menos ${needed} análises no saldo. Você tem ${available}. Esse mínimo não será descontado.`;
                progress.textContent = `Faltam ${shortfall} para atingir o mínimo`;
            } else {
                title.textContent = "Saldo insuficiente para esta análise";
                text.textContent = `Esta função custa ${needed} análises e você tem ${available}. Peça um código pelo WhatsApp para continuar.`;
                progress.textContent = `Faltam ${shortfall} análises`;
            }
            return;
        }

        // blocked
        const dailyProfile = getDailyProfile();
        if (dailyProfile.lastClaimDate !== dayKey()) {
            title.textContent = "Seu login diário está disponível";
            text.textContent = `Use o botão compacto na barra de saldo acima para receber +${CFG.dailyLoginReward} entradas.`;
            clock.hidden = true;
            progress.textContent = `${CFG.dailyLoginReward} entradas aguardando resgate`;
            return;
        }
        title.textContent = "Você chegou ao limite diário";

        if (state.nextRefillAt) {
            const next = CFG.refills[state.stage];
            text.textContent = `Aguarde para receber +${next.amount} análises.`;
            clockLabel.textContent = "Próxima liberação em";
            clock.querySelector("strong").textContent = formatCountdown(state.nextRefillAt - Date.now());
        } else {
            text.textContent = `Você usou as ${TOTAL_DAILY} análises de hoje. Novas análises serão liberadas amanhã.`;
            clockLabel.textContent = "Volta a liberar em";
            clock.querySelector("strong").textContent = formatCountdown(nextMidnight() - Date.now());
        }

        progress.textContent = `${releasedToday()} de ${TOTAL_DAILY} análises do dia já liberadas`;
    }

    function openModal(mode, details = null) {
        const modal = $("limitModal");
        if (!modal) return;

        modalMode = mode;
        insufficientRequest = mode === "need" ? {
            amount: Math.max(1, Math.floor(Number(details?.amount) || 1)),
            purpose: String(details?.purpose || "Análise"),
            threshold: Boolean(details?.threshold)
        } : null;
        lastRefillNotice = 0;
        lastFocus = document.activeElement;
        modal.hidden = false;
        document.body.classList.add("limit-open");

        const support = $("limitWhatsApp");
        if (support) {
            let user = "";
            try { user = (JSON.parse(localStorage.getItem("goplay_session")) || {}).username || ""; } catch {}
            const message = insufficientRequest
                ? insufficientRequest.threshold
                    ? `Olá! Preciso aumentar meu saldo para ativar ${insufficientRequest.purpose} no GO PLAY. O requisito é manter pelo menos ${insufficientRequest.amount} análises, e tenho ${remainingTotal()} disponíveis.` + (user ? ` Meu usuário: ${user}` : "")
                    : `Olá! Preciso de mais análises para usar ${insufficientRequest.purpose} no GO PLAY. São necessárias ${insufficientRequest.amount} análises e tenho ${remainingTotal()} disponíveis.` + (user ? ` Meu usuário: ${user}` : "")
                : "Olá! Cheguei ao limite diário de análises no GO PLAY e quero receber um código bônus." + (user ? ` Meu usuário: ${user}` : "");
            support.href = `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(message)}`;
        }

        const input = $("limitCodeInput");
        const msg = $("limitCodeMsg");
        if (input) input.value = "";
        if (msg) { msg.textContent = ""; msg.dataset.type = ""; }

        renderModal();

        requestAnimationFrame(() => {
            modal.classList.add("is-open");
            (mode === "redeem" ? input : $("limitClose"))?.focus();
        });
    }

    function closeModal() {
        const modal = $("limitModal");
        if (!modal || modal.hidden) return;

        superPending = false;
        insufficientRequest = null;
        modal.classList.remove("is-open");
        modal.hidden = true;
        document.body.classList.remove("limit-open");
        lastFocus?.focus?.();
    }

    function bindUI() {
        const modal = $("limitModal");
        if (!modal) return;

        $("limitClose")?.addEventListener("click", closeModal);
        modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });

        document.addEventListener("keydown", e => {
            if (modal.hidden) return;

            if (e.key === "Escape") { closeModal(); return; }

            // Mantém o foco dentro do aviso
            if (e.key === "Tab") {
                const items = [...modal.querySelectorAll("button, a[href], input")]
                    .filter(el => !el.disabled && el.offsetParent !== null);
                if (!items.length) return;
                const first = items[0], last = items[items.length - 1];
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
        });

        $("limitOpenCode")?.addEventListener("click", () => {
            openModal(remainingTotal() <= 0 ? "limit" : "redeem");
        });

        $("limitCodeForm")?.addEventListener("submit", async e => {
            e.preventDefault();
            const input = $("limitCodeInput");
            const msg = $("limitCodeMsg");
            const submit = $("limitCodeForm")?.querySelector("[type='submit']");
            if (submit?.disabled) return;
            if (submit) submit.disabled = true;
            let result;
            try { result = await redeem(input.value); }
            catch (error) {
                console.error("Falha ao confirmar resgate do código:", error);
                result = { ok: false, message: "Não foi possível confirmar o código. Nenhum crédito local foi alterado." };
            } finally {
                if (submit) submit.disabled = false;
            }

            msg.textContent = result.message;
            msg.dataset.type = result.ok ? "success" : "error";

            if (result.ok && result.super) {
                input.value = "";
                msg.textContent = "";
                renderModal();
                return;
            }

            if (result.ok && result.zero) {
                input.value = "";
                setTimeout(closeModal, 1800);
                return;
            }

            if (result.ok) {
                input.value = "";
                setTimeout(() => {
                    const required = modalMode === "need" ? insufficientRequest?.amount || 1 : 1;
                    if (remainingTotal() >= required) closeModal();
                }, 1800);
            }
        });

        // Formata o código enquanto digita: XXXX-XXXX-XXXX
        $("limitCodeInput")?.addEventListener("input", e => {
            const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
            e.target.value = (clean.match(/.{1,4}/g) || []).join("-");
        });

        const wa = $("limitWhatsApp");
        if (wa) {
            // Usa o usuário logado (login.js) para você saber quem está pedindo o bônus
            let user = "";
            try { user = (JSON.parse(localStorage.getItem("goplay_session")) || {}).username || ""; } catch {}

            const text = encodeURIComponent(
                "Olá! Cheguei ao limite diário de análises no GO PLAY e quero receber um código bônus." +
                (user ? ` Meu usuário: ${user}` : "")
            );
            wa.href = `https://wa.me/${CFG.whatsapp}?text=${text}`;
        }
    }

    /* ---------- Inicialização ---------- */

    function tick() {
        sync();
        render();
    }

    function setupTestBadge() {
        if (!TEST) return;

        const badge = document.createElement("div");
        badge.style.cssText =
            "position:fixed;left:12px;bottom:12px;z-index:10001;display:flex;align-items:center;gap:8px;" +
            "padding:8px 12px;background:#d7a934;color:#1a1403;border-radius:10px;" +
            "font:700 12px Inter,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.5)";
        badge.innerHTML = "<span>MODO TESTE</span>";

        const reset = document.createElement("button");
        reset.type = "button";
        reset.textContent = "Reiniciar saldo";
        reset.style.cssText =
            "padding:5px 9px;background:#1a1403;color:#d7a934;border:0;border-radius:7px;font:700 12px Inter,sans-serif;cursor:pointer";
        reset.addEventListener("click", () => {
            state = defaultState();
            save();
            render();
            closeModal();
        });

        badge.appendChild(reset);
        document.body.appendChild(badge);
    }

    bindUI();
    setupTestBadge();
    tick();
    setInterval(tick, 1000);

    document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });

    // A nuvem é a autoridade: outra aba nunca pode substituir o estado por snapshot local.
    window.addEventListener("storage", e => {
        if (e.key === CFG.storageKey && !activeWalletUserId) { state = load(); render(); }
        if (activeWalletUserId && e.key === walletScopedKey(activeWalletUserId) && e.newValue) {
            try {
                const incoming = cleanWalletForUser(JSON.parse(e.newValue), activeWalletUserId);
                if (JSON.stringify(incoming) !== JSON.stringify(cleanWalletForUser(state, activeWalletUserId))) {
                    void refreshWalletFromServer();
                }
            } catch (_) { /* ignora snapshot de outra aba inválido */ }
        }
    });

    window.addEventListener("goplay:supabase-auth-state", event => {
        const kind = event.detail?.event;
        if (kind === "SIGNED_OUT") { walletCloudReady = false; activateWalletAccount(null); return; }
        if (["SIGNED_IN", "INITIAL_SESSION", "TOKEN_REFRESHED", "USER_UPDATED"].includes(kind)) {
            window.GOPlayCloudSync?.ready().then(activateWalletAccount).catch(() => activateWalletAccount(null));
        }
    });
    window.GOPlayCloudSync?.ready().then(activateWalletAccount).catch(() => activateWalletAccount(null));
    window.addEventListener("online", () => {
        if (activeWalletUserId) activateWalletAccount(activeWalletUserId);
    });

    window.GOPlayLimits = {
        consumir: consume,
        restantes: () => { sync(); return remainingTotal(); },
        exigirSaldo: requireBalance,
        abrir: openModal,
        obterLoginDiario: getDailyLoginStatus,
        resgatarLoginDiario: claimDailyLogin
    };

})();
