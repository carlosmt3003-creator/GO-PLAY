-- GO PLAY: carteira transacional. Documentos wallet existentes nunca são
-- substituídos pelo bootstrap; toda alteração passa por operação serializada.
CREATE TABLE public.goplay_wallet_operation_receipts (
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    operation_id uuid NOT NULL,
    operation_type text NOT NULL CHECK (operation_type IN ('consume', 'claim_daily', 'redeem')),
    result jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, operation_id)
);
ALTER TABLE public.goplay_wallet_operation_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.goplay_wallet_operation_receipts FROM PUBLIC, anon, authenticated;

CREATE TABLE public.goplay_wallet_codes (
    code_hash text PRIMARY KEY,
    reward_type text NOT NULL CHECK (reward_type IN ('INF', 'ZERO', 'U30', '5', '10', '25', 'R', 'R25'))
);
REVOKE ALL ON TABLE public.goplay_wallet_codes FROM PUBLIC, anon, authenticated;

-- Hashes correspondem ao hashCode síncrono de limites.js; sem códigos em claro.
INSERT INTO public.goplay_wallet_codes (code_hash, reward_type) VALUES
    ('18pvsr92hqa', 'INF'),
    ('3tveuz15ym', 'ZERO'),
    ('lkq190l74g', 'U30'),
    ('jnlb33v3fd', 'U30'),
    ('1hgzxpjvl4j', 'U30'),
    ('11penhj4wlh', 'U30'),
    ('19xbs1qr8d8', 'U30'),
    ('insd8tv1ps', 'U30'),
    ('110pxlhvjgr', 'U30'),
    ('ubl6ob2cz7', 'U30'),
    ('fqyu0p8k0l', 'U30'),
    ('242ay9iwszh', 'U30'),
    ('v75k9oe5j3', 'U30'),
    ('2c4a6pwt7u6', 'U30'),
    ('1nkwnc07ff2', 'U30'),
    ('1qab5dgytjo', 'U30'),
    ('o18bxp5yrp', 'U30'),
    ('cwpcxfeask', '5'),
    ('gun01afguk', '5'),
    ('n06tn7jz92', '5'),
    ('zid2ny47ro', '5'),
    ('2cxx1e4hbpw', '5'),
    ('2gd1v2lodbz', '5'),
    ('1rw8ebj2u1r', '5'),
    ('1tp6dew6qo4', '5'),
    ('ejblpgwvhj', '5'),
    ('11ylbvttyui', '5'),
    ('erips94eq1', '5'),
    ('1vbm3dy6qj5', '5'),
    ('itpse9381u', '5'),
    ('15cpv9m1s8', '5'),
    ('21v8bi1y7p8', '5'),
    ('fsidobwypy', '5'),
    ('1dnrntz0r5l', '5'),
    ('1ss191ps9mb', '5'),
    ('1k77qcqla71', '5'),
    ('mp9mzfh8j4', '5'),
    ('pppyvk8l0h', '5'),
    ('2a1mwtvs1s7', '5'),
    ('1j7tfsq0mht', '5'),
    ('1bdv6wvl4ve', '5'),
    ('g8dpxajny0', '5'),
    ('28wds49qsqc', '5'),
    ('2f9flf48y2b', '5'),
    ('yh8tqmw3ak', '5'),
    ('2exjpttqzh1', '5'),
    ('l4b9uair8q', '5'),
    ('nv94r2n6bs', '5'),
    ('2e0pc3tmtkq', '5'),
    ('22xv48bt758', '5'),
    ('d6iks1uqrm', '5'),
    ('20lhg2ozseq', '5'),
    ('idwpzih3jy', '5'),
    ('28lby8sjbns', '5'),
    ('e0v86jqey3', '5'),
    ('27igg9al3io', '5'),
    ('lp3mq7qv3w', '5'),
    ('90f9fcm57n', '5'),
    ('sa1seqm42g', '5'),
    ('6qw617a5e2', '5'),
    ('1i9bercrr6x', '5'),
    ('1owx9muel72', '5'),
    ('1z57gtmh0p7', '5'),
    ('28t8jpnx2fe', '5'),
    ('25oikcmzwyy', '5'),
    ('uwrg32yupd', '5'),
    ('u7gkh9xdf4', '5'),
    ('167njjrd2e7', '10'),
    ('9pdd5p8hxh', '10'),
    ('nm51duef2t', '10'),
    ('1rqxvh0ie30', '10'),
    ('1yavqf1rlv5', '10'),
    ('28uo2myestw', '10'),
    ('23aet6twokz', '10'),
    ('1i9ac1vhc9n', '10'),
    ('1u88qy5hw8u', '10'),
    ('2fyeb3i9821', '10'),
    ('5dun3oqe9a', '10'),
    ('1ih9bskbri9', '10'),
    ('12gcslct583', '10'),
    ('1jy3al6oe25', '10'),
    ('1wq3lxrn9hc', '10'),
    ('1vwopt0tstv', '10'),
    ('c9hdm00izu', '10'),
    ('2exm0chw4lx', '10'),
    ('4f56crdytj', '10'),
    ('ww74z87m7p', '10'),
    ('1xtk9xm5d9e', '10'),
    ('1wdys7y8cf9', '10'),
    ('1vfqryt26x', '10'),
    ('3bhoyvtvoa', '10'),
    ('2u5grvh3j0', '10'),
    ('wm8eztajue', '10'),
    ('20o7sjwe2ap', '10'),
    ('1bp5pib6fty', '10'),
    ('r7khtrafy6', '10'),
    ('1880crgr4nn', '10'),
    ('136c6kx0g2h', '10'),
    ('1fyb2ibtzjr', '10'),
    ('1kzjwudtlui', '10'),
    ('xbdmn7z6wm', '10'),
    ('2cx8xgpyy02', '10'),
    ('15zzpa4ny7m', '10'),
    ('2bc1ov5jx9z', '10'),
    ('1po8862mg5r', '10'),
    ('2ebkez8qizi', '10'),
    ('1ae59po6goo', '10'),
    ('gb9wigke1k', '10'),
    ('25wda2hvqoh', '10'),
    ('1bgejv4w6sd', '10'),
    ('2a2ixof68n1', '10'),
    ('2cdd7ivl3zr', '10'),
    ('1kxqv2x2zlt', '10'),
    ('28kplpb0sjd', '10'),
    ('1qxqiieyzie', '10'),
    ('og1uqbvort', '10'),
    ('x2rt1ewn7q', '10'),
    ('26bt7f9vsvq', 'R'),
    ('19ngk9vh517', 'R'),
    ('2bmvhe4gunt', 'R'),
    ('tt9hept2d9', 'R'),
    ('psestzk4n0', 'R'),
    ('26mbzsjt1cd', 'R'),
    ('1k2wzw003so', 'R'),
    ('24uodmk4svg', 'R'),
    ('17ym5s4k7o', 'R'),
    ('16mltvuul33', 'R'),
    ('b0p40x1l2u', 'R'),
    ('z2mr2re9xz', 'R'),
    ('5crz6xndb5', 'R'),
    ('29bub8roefk', 'R'),
    ('1r2yxyyp3o1', 'R'),
    ('m7i98bm88w', 'R'),
    ('2c306e0jsht', 'R'),
    ('1kpz4vl6l7w', 'R'),
    ('1bsesm9hisw', 'R'),
    ('4p1q3ool1r', 'R'),
    ('22augjillks', 'R'),
    ('xyz5vq91nf', 'R'),
    ('ybykru3ikr', 'R'),
    ('20mx9602ob9', 'R'),
    ('asixfzr2tf', 'R'),
    ('1zets3byka4', 'R'),
    ('1aduamwh5g3', 'R'),
    ('1fsz3y8wxo4', 'R'),
    ('23zr1rhvpc', 'R'),
    ('ib1ldfl9a1', 'R'),
    ('l50tx9ooxr', 'R'),
    ('1vjq16veuo2', 'R'),
    ('15t37sxpqw5', 'R'),
    ('1gh09tft1ic', 'R'),
    ('j88q2it6gi', 'R'),
    ('2aqj4r5ljg', 'R'),
    ('29o5hhjdz8o', 'R'),
    ('775ftus9on', 'R'),
    ('n28im3mxle', 'R'),
    ('c2k4bqw7h4', 'R'),
    ('25safrx8wh1', 'R'),
    ('1wdid5gx41g', 'R'),
    ('23zar89in0t', 'R'),
    ('2fgju8od8gw', 'R'),
    ('rpd88d6wvc', 'R'),
    ('2f807l6w3lm', 'R'),
    ('myjung2i7s', 'R'),
    ('1elwqvwksbf', 'R'),
    ('11j2hdkl4du', 'R'),
    ('1ffva2kvl6d', 'R'),
    ('1e7prwmkjuv', '10'),
    ('1t1oi1jkc48', '10'),
    ('tyc1of7txv', '10'),
    ('18wpxqzqhne', '10'),
    ('6ndqt9ggha', '10'),
    ('iijp18a0u2', '10'),
    ('ntj43jpbs5', '10'),
    ('tzqwz4mnpj', '10'),
    ('16f3or808ta', '10'),
    ('ntkjfjtt0o', '10'),
    ('1gqtuenjk5s', '10'),
    ('1manr6gfpb8', '10'),
    ('ves05ruc4o', '10'),
    ('28bnri47398', '10'),
    ('27jzbxdpkvf', '10'),
    ('2cgh028f1cl', '10'),
    ('151lsfoj76z', '10'),
    ('w8mukdm5gy', '10'),
    ('14haitcb8yv', '10'),
    ('1winn8amrm', '10'),
    ('huvhj150w4', '10'),
    ('2djqaa50ioa', '10'),
    ('1qohhu9szk7', '10'),
    ('1mrof56wbr7', '10'),
    ('1upskju5p1w', '10'),
    ('27yy7et3awg', '10'),
    ('j18rwmevox', '10'),
    ('2ca4aa6ujw5', '10'),
    ('4pygf8iesy', '10'),
    ('1i4t8xn04lq', '10'),
    ('2dv40dsok42', '10'),
    ('1astfetdim0', '10'),
    ('qrmmicd80t', '10'),
    ('25cmjtpbo88', '10'),
    ('28evjbu3el8', '10'),
    ('o0h1cyzlz5', '10'),
    ('cx4zzp7tq8', '10'),
    ('n6cdfvvqtv', '10'),
    ('1bgkahoj8mb', '10'),
    ('3uxigmchq3', '10'),
    ('1ozz2w3axcv', '10'),
    ('1r6awyzq6ei', '10'),
    ('nub9u4xse5', '10'),
    ('mk0geibeuq', '10'),
    ('1eapde0jz0e', '10'),
    ('2cx8lkwc4qa', '10'),
    ('1pxvwavh2sy', '10'),
    ('r890tu2c23', '10'),
    ('c2x133cel3', '10'),
    ('vt1a65kls4', '10'),
    ('7vvshyhfo7', '25'),
    ('pe8azfwkmh', '25'),
    ('np952a9ff3', '25'),
    ('1j0l6uq56m9', '25'),
    ('2e6caw778bf', '25'),
    ('2993a5tjb8j', '25'),
    ('105gdgocrpr', '25'),
    ('2eipvnvf8hb', '25'),
    ('21inm97g4ja', '25'),
    ('t4z760fwx5', '25'),
    ('17jwxp07ts1', '25'),
    ('a4dj0wn4ov', '25'),
    ('3mxkc9lwt1', '25'),
    ('b1hnolgp5m', '25'),
    ('i9s30l0e1', '25'),
    ('1elrh79eo4t', '25'),
    ('1ps11hq29d0', '25'),
    ('929llfmi6q', '25'),
    ('2aqdtndv5p2', '25'),
    ('3t44ejj8rt', '25'),
    ('50chfiecqu', '25'),
    ('28wqo0x81ez', '25'),
    ('2f09xnjx8bo', '25'),
    ('ks5wlz48j4', '25'),
    ('2c4mg7w49ak', '25'),
    ('l692qs17yb', '25'),
    ('nhonzj0j8', '25'),
    ('278craqzazt', '25'),
    ('prbs7xy3qb', '25'),
    ('4a5daje3k', '25'),
    ('1nj0l0rqlkk', '25'),
    ('ykf08gthrw', '25'),
    ('4ywd1c1m93', '25'),
    ('17liy1ngas6', '25'),
    ('1lqrg6rfgr1', '25'),
    ('nabo5hdyxp', '25'),
    ('4ookynk0l7', '25'),
    ('10e445wvizz', '25'),
    ('1p6j3nbmd0w', '25'),
    ('1omeaeuji9k', '25'),
    ('7ocdf3pvy2', '25'),
    ('2a37tfk3kk5', '25'),
    ('10oxz93vnoh', '25'),
    ('1lud63kfpcv', '25'),
    ('1pj7o49ewv2', '25'),
    ('1z6fz88g89a', '25'),
    ('1ep9u77rdv6', '25'),
    ('107uw8bqb90', '25'),
    ('1xbj94wh5dq', '25'),
    ('25pv6mf8bsx', '25'),
    ('1xa5tlcx6u7', 'R25'),
    ('djuai38gui', 'R25'),
    ('ay2j1v89ad', 'R25'),
    ('24d7jj2wq7i', 'R25'),
    ('1zb2wamjg8h', 'R25'),
    ('14c6q83hut1', 'R25'),
    ('1a6z8hlasv1', 'R25'),
    ('1yl6wzzsgp4', 'R25'),
    ('29y2e12lmup', 'R25'),
    ('1kbwhs9eux9', 'R25'),
    ('19vllipcgph', 'R25'),
    ('25afvyknq8t', 'R25'),
    ('15aiqucqp5o', 'R25'),
    ('15ff1crpp1i', 'R25'),
    ('ry6wh5h6zn', 'R25'),
    ('5oirbf0y7b', 'R25'),
    ('260u7yih0e1', 'R25'),
    ('uy9oksp6tc', 'R25'),
    ('29xphry65bv', 'R25'),
    ('ggfrqpozgh', 'R25'),
    ('12de7skiz3m', 'R25'),
    ('agnsoro8c9', 'R25'),
    ('1a85ohaom6j', 'R25'),
    ('2282auc26vs', 'R25'),
    ('25e4x0yrglz', 'R25'),
    ('26vo5vg61fo', 'R25'),
    ('pq0io5e6t3', 'R25'),
    ('162mohb79zh', 'R25'),
    ('mz1t0vpphs', 'R25'),
    ('ghhgoqva73', 'R25'),
    ('2fbhh6myb0w', 'R25'),
    ('2abqwyyipz7', 'R25'),
    ('ftw1sfrjac', 'R25'),
    ('21ogdw2xlva', 'R25'),
    ('17bpd9pdsa6', 'R25'),
    ('qlg6k0cv8r', 'R25'),
    ('1a0slgy3fmz', 'R25'),
    ('1q2unl6yv3r', 'R25'),
    ('1qwqmmcoejo', 'R25'),
    ('1x9lt1x9ic4', 'R25'),
    ('su6xnjvph7', 'R25'),
    ('18dmel0bvdm', 'R25'),
    ('1bjssn8lf85', 'R25'),
    ('13dpmq26s8k', 'R25'),
    ('20t6rcsk2y', 'R25'),
    ('fp3338prji', 'R25'),
    ('158bfauvqsa', 'R25'),
    ('14soaf6cc3i', 'R25'),
    ('1tapko9rx2e', 'R25'),
    ('fbi8r2cmtp', 'R25'),
    ('80hm90o2x6', 'U30'),
    ('1bnzzk7ulgr', 'U30'),
    ('1o5bd0g87aj', 'U30'),
    ('26dchuy708d', 'U30'),
    ('2epjck9zlc', 'U30'),
    ('1oqnsm6k77r', 'U30'),
    ('60v1g5k3k2', 'U30'),
    ('4l47pnuzpz', 'U30'),
    ('1w1qnn0v46l', 'U30'),
    ('zfrz6gvee9', 'U30'),
    ('24n4qtslf0d', '10'),
    ('hg6rwnpcbi', '10'),
    ('1rm76zsccm3', '10'),
    ('zz2g4ocipa', '10'),
    ('1j17tg6wkpb', '10'),
    ('2f4aw1rbr9j', '10'),
    ('1e6hnia1o6v', '10'),
    ('12qgc3fz3am', '10'),
    ('e47s8q12hu', '10'),
    ('1xp41mg0pwq', '10'),
    ('hhmnrodb3h', '10'),
    ('8lle6rizn9', '10'),
    ('1yl8p0vqohe', '10'),
    ('9swmo1uix9', '10'),
    ('7ux7zj1ogp', '10'),
    ('9mq1mx3ly3', '10'),
    ('lcy22jrekn', '10'),
    ('20rz9jkpi8f', '10'),
    ('1he50w0ovdk', '10'),
    ('l0kl89j2m5', '10'),
    ('1ebxhou8tbf', '10'),
    ('1gug5ivp6ej', '10'),
    ('244ngm6vd2e', '10'),
    ('189n6bqnklr', '10'),
    ('19x42qf5x3b', '10'),
    ('5e63lgw1ax', '10'),
    ('2ga7du1nf3z', '10'),
    ('xknkz9ehny', '10'),
    ('23gyb5vggqe', '10'),
    ('f86rfhr8iv', '10'),
    ('1lfrgqr46ki', '10'),
    ('jijq1v9h7c', '10'),
    ('rb4vw68gm2', '10'),
    ('lzbhyq3wm4', '10'),
    ('iiw4f9jtkp', '10'),
    ('1y2xuxthqof', '10'),
    ('ig2249l638', '10'),
    ('1q8acj996ap', '10'),
    ('1kh3pja90wq', '10'),
    ('8t9sv78otr', '10'),
    ('1wadfni4tbo', '10'),
    ('yej3ipc79a', '10'),
    ('a6kmk39scp', '10'),
    ('21v067mgzut', '10'),
    ('1795v8o1tnb', '10'),
    ('1aq0nn4yt8i', '10'),
    ('ktx908j198', '10'),
    ('1ktwgf5a98w', '10'),
    ('i409slo6jn', '10'),
    ('1ekst2bs19v', '10'),
    ('xfdqbndufe', '25'),
    ('nwfqq6radu', '25'),
    ('1j4pxor0i42', '25'),
    ('153ikqf3pz3', '25'),
    ('z2umjdnqap', '25'),
    ('h28cscga9o', '25'),
    ('15ioc6prg1x', '25'),
    ('2ao9r48m4re', '25'),
    ('1lglholki5l', '25'),
    ('77s4z40ict', '25'),
    ('w3yzwvczsf', '25'),
    ('294v6n3y0b0', '25'),
    ('15nhcee2ell', '25'),
    ('yume4a7bpv', '25'),
    ('1dnqvfi3qtz', '25'),
    ('k8c59bpr9a', '25'),
    ('mfmxjw6j9v', '25'),
    ('293ncprtp96', '25'),
    ('l9e8yuysf9', '25'),
    ('ehz8h2jc92', '25'),
    ('14cma0zj187', '25'),
    ('20j5isiznlv', '25'),
    ('1ae4fb7427u', '25'),
    ('1zbz3k6gm78', '25'),
    ('8dvuudaw38', '25'),
    ('xfc0m1yf9w', '25'),
    ('1q3wwdfenyd', '25'),
    ('7drj63o4a0', '25'),
    ('1ioao7nyyjh', '25'),
    ('2btfskgps0i', '25'),
    ('1d0bmglcno8', '25'),
    ('1wss8yq63cd', '25'),
    ('qe56rup4yi', '25'),
    ('zwnjoponf5', '25'),
    ('1wl490e1h9w', '25'),
    ('pk3l2pm3qy', '25'),
    ('26xk0jfc1y2', '25'),
    ('euonu4lj2l', '25'),
    ('hhe8awj6jy', '25'),
    ('1np2ablu6gv', '25'),
    ('20n8a40nm8r', '25'),
    ('23ykpdk1yj', '25'),
    ('2b8c6516zte', '25'),
    ('2fcmr7459gm', '25'),
    ('1h1sc2l5ttj', '25'),
    ('70ha9xwdg3', '25'),
    ('1dp6nlztb4s', '25'),
    ('1lya18praja', '25'),
    ('21jzw0vvan9', '25'),
    ('21rvkf6yjc', '25'),
    ('4040dabtlz', 'R25'),
    ('1mxfgsgfax0', 'R25'),
    ('5otn7e1sxt', 'R25'),
    ('2c82wgl5bku', 'R25'),
    ('rsfz70t048', 'R25'),
    ('2ca2qnldny4', 'R25'),
    ('1vt0f29sfic', 'R25'),
    ('54n7ge9h8h', 'R25'),
    ('1uoguohdxhh', 'R25'),
    ('g4m1md4739', 'R25'),
    ('10b7f4c1at4', 'R25'),
    ('1zqml7x5ho0', 'R25'),
    ('1tqqzm0wzg3', 'R25'),
    ('1myyozpf4vy', 'R25'),
    ('1ikeeej5csi', 'R25'),
    ('20pdya8f6tv', 'R25'),
    ('it3g9lko8c', 'R25'),
    ('wm68oqe9qw', 'R25'),
    ('13nqtolpxz5', 'R25'),
    ('ephuupra4d', 'R25'),
    ('1914txg34dm', 'R25'),
    ('1ygshv9wsnh', 'R25'),
    ('1k9h0edev10', 'R25'),
    ('1n9exx9njkk', 'R25'),
    ('2bmgcctnmbp', 'R25'),
    ('2bxhzc4as3u', 'R25'),
    ('1r962nlsmsa', 'R25'),
    ('16h2b68kjgg', 'R25'),
    ('g6ik6q8jn4', 'R25'),
    ('u6a8g9qsc4', 'R25'),
    ('yn6sgygud0', 'R25'),
    ('2b2jttpkimt', 'R25'),
    ('jtz45tl6zd', 'R25'),
    ('1tgtczv776m', 'R25'),
    ('2g8dbd0rw2p', 'R25'),
    ('28ezchz3fts', 'R25'),
    ('1wghrac1a5t', 'R25'),
    ('299z60i70kf', 'R25'),
    ('21t625j9aqt', 'R25'),
    ('1oje884e8zj', 'R25'),
    ('27zvwb9pm8d', 'R25'),
    ('8rkb39f2mr', 'R25'),
    ('a7qw3ryyvd', 'R25'),
    ('1fpw22hsl9m', 'R25'),
    ('1rritfwsymr', 'R25'),
    ('aqt8saxcv9', 'R25'),
    ('1xnqebh53qv', 'R25'),
    ('cnqwngx0zp', 'R25'),
    ('1z0eif0mse', 'R25'),
    ('2xvh9yxb9y', 'R25'),
    ('wp7wudac62', 'U30'),
    ('10n0mdw343e', 'U30'),
    ('2406h7xoa0g', 'U30'),
    ('25tyjdjxtj4', 'U30'),
    ('44c5jjcctg', 'U30'),
    ('1dh8ldq6u91', 'U30'),
    ('1kucwjhe0lk', 'U30'),
    ('xwvn3fmcik', 'U30'),
    ('19upo3jocn8', 'U30'),
    ('58u43dgl29', 'U30'),
    ('1qrrgkdgb93', 'U30'),
    ('18q2h0h1tjk', 'U30'),
    ('f6575zxvfo', 'U30'),
    ('1xs90p7hz4y', 'U30'),
    ('1s2ccnf2kdc', 'U30');

CREATE OR REPLACE FUNCTION public.goplay_wallet_clamped_int(
    p_value jsonb, p_default integer, p_min integer, p_max integer
)
RETURNS integer
LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE v_text text; v_number numeric;
BEGIN
    IF p_value IS NULL OR jsonb_typeof(p_value) NOT IN ('number', 'string') THEN RETURN p_default; END IF;
    v_text := p_value #>> '{}';
    IF v_text !~ '^-?[0-9]{1,12}$' THEN RETURN p_default; END IF;
    v_number := v_text::numeric;
    RETURN LEAST(p_max, GREATEST(p_min, v_number))::integer;
END;
$$;
REVOKE ALL ON FUNCTION public.goplay_wallet_clamped_int(jsonb, integer, integer, integer) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.goplay_wallet_clamped_numeric(
    p_value jsonb, p_default numeric, p_min numeric, p_max numeric
)
RETURNS numeric
LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE v_text text; v_number numeric;
BEGIN
    IF p_value IS NULL OR jsonb_typeof(p_value) NOT IN ('number', 'string') THEN RETURN p_default; END IF;
    v_text := p_value #>> '{}';
    IF v_text !~ '^-?[0-9]{1,16}(\.[0-9]{1,4})?$' THEN RETURN p_default; END IF;
    v_number := v_text::numeric;
    RETURN LEAST(p_max, GREATEST(p_min, v_number));
END;
$$;
REVOKE ALL ON FUNCTION public.goplay_wallet_clamped_numeric(jsonb, numeric, numeric, numeric) FROM PUBLIC, anon, authenticated;

-- Sanitiza apenas a semente inicial quando não existe linha remota. Se já existe
-- documento, bootstrap retorna-o sem compará-lo com snapshots locais.
CREATE OR REPLACE FUNCTION public.goplay_wallet_sanitize_seed(
    p_wallet jsonb, p_user_id uuid, p_today date, p_now_ms numeric
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_wallet jsonb;
    v_profile jsonb;
    v_profile_key text := 'user:auth:' || p_user_id::text;
    v_profiles jsonb;
    v_wallet_day date;
    v_claim_dates jsonb := '[]'::jsonb;
    v_item jsonb;
    v_text text;
BEGIN
    IF p_wallet IS NOT NULL AND (jsonb_typeof(p_wallet) <> 'object' OR pg_column_size(p_wallet) > 262144) THEN
        RAISE EXCEPTION 'GO_PLAY_INVALID_WALLET_SEED' USING ERRCODE = '22023';
    END IF;
    v_wallet := COALESCE(p_wallet, '{}'::jsonb);
    BEGIN v_wallet_day := NULLIF(v_wallet->>'day', '')::date; EXCEPTION WHEN OTHERS THEN v_wallet_day := NULL; END;
    v_wallet := jsonb_set(v_wallet, '{day}', to_jsonb(p_today::text), true);
    IF v_wallet_day IS DISTINCT FROM p_today THEN
        v_wallet := jsonb_set(v_wallet, '{balance}', '0'::jsonb, true);
        v_wallet := jsonb_set(v_wallet, '{stage}', '0'::jsonb, true);
        v_wallet := jsonb_set(v_wallet, '{nextRefillAt}', '0'::jsonb, true);
    ELSE
        v_wallet := jsonb_set(v_wallet, '{balance}', to_jsonb(public.goplay_wallet_clamped_int(v_wallet->'balance', 0, 0, 20)), true);
        v_wallet := jsonb_set(v_wallet, '{stage}', to_jsonb(public.goplay_wallet_clamped_int(v_wallet->'stage', 0, 0, 2)), true);
        v_wallet := jsonb_set(v_wallet, '{nextRefillAt}', to_jsonb(public.goplay_wallet_clamped_numeric(v_wallet->'nextRefillAt', 0, 0, p_now_ms + 7200000)), true);
    END IF;
    v_wallet := jsonb_set(v_wallet, '{bonus}', to_jsonb(public.goplay_wallet_clamped_int(v_wallet->'bonus', 0, 0, 1000000)), true);
    v_wallet := jsonb_set(v_wallet, '{wrong}', to_jsonb(public.goplay_wallet_clamped_int(v_wallet->'wrong', 0, 0, 4)), true);
    v_wallet := jsonb_set(v_wallet, '{lockedUntil}', to_jsonb(public.goplay_wallet_clamped_numeric(v_wallet->'lockedUntil', 0, 0, p_now_ms + 60000)), true);
    v_wallet := jsonb_set(v_wallet, '{unlimitedUntil}', to_jsonb(public.goplay_wallet_clamped_numeric(v_wallet->'unlimitedUntil', 0, 0, 9999999999999)), true);
    v_wallet := jsonb_set(v_wallet, '{unlimitedForever}', to_jsonb(v_wallet->'unlimitedForever' = 'true'::jsonb), true);
    v_wallet := jsonb_set(v_wallet, '{used}', CASE WHEN jsonb_typeof(v_wallet->'used') = 'array' THEN v_wallet->'used' ELSE '[]'::jsonb END, true);

    v_profiles := CASE WHEN jsonb_typeof(v_wallet->'dailyLoginProfiles') = 'object' THEN v_wallet->'dailyLoginProfiles' ELSE '{}'::jsonb END;
    v_profile := CASE WHEN jsonb_typeof(v_profiles->v_profile_key) = 'object' THEN v_profiles->v_profile_key ELSE '{}'::jsonb END;
    IF jsonb_typeof(v_profile->'claimDates') = 'array' THEN
        FOR v_item IN SELECT value FROM jsonb_array_elements(v_profile->'claimDates') LOOP
            v_text := v_item #>> '{}';
            IF v_text ~ '^\d{4}-\d{2}-\d{2}$' THEN v_claim_dates := v_claim_dates || to_jsonb(v_text); END IF;
        END LOOP;
    END IF;
    v_profile := jsonb_build_object(
        'totalLogins', public.goplay_wallet_clamped_int(v_profile->'totalLogins', 0, 0, 10000000),
        'lastClaimDate', CASE WHEN COALESCE(v_profile->>'lastClaimDate', '') ~ '^\d{4}-\d{2}-\d{2}$' THEN v_profile->>'lastClaimDate' ELSE '' END,
        'streak', public.goplay_wallet_clamped_int(v_profile->'streak', 0, 0, 10000000),
        'claimDates', v_claim_dates,
        'rewardBalance', public.goplay_wallet_clamped_int(v_profile->'rewardBalance', 0, 0, 1000000)
    );
    v_wallet := jsonb_set(v_wallet, '{dailyLoginProfiles}', jsonb_build_object(v_profile_key, v_profile), true);
    RETURN v_wallet;
END;
$$;
REVOKE ALL ON FUNCTION public.goplay_wallet_sanitize_seed(jsonb, uuid, date, numeric) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.goplay_wallet_bootstrap(p_expected_user_id uuid, p_initial_wallet jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_document jsonb;
    v_revision bigint;
    v_today date := (clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
    v_now_ms numeric := floor(extract(epoch FROM clock_timestamp()) * 1000);
BEGIN
    IF v_user_id IS NULL OR p_expected_user_id IS DISTINCT FROM v_user_id THEN
        RAISE EXCEPTION 'GO_PLAY_AUTH_REQUIRED' USING ERRCODE = '42501';
    END IF;
    SELECT document, revision INTO v_document, v_revision FROM public.goplay_user_documents
    WHERE user_id = v_user_id AND document_type = 'wallet' FOR UPDATE;
    IF FOUND THEN
        IF jsonb_typeof(v_document #> '{wallet,value}') IS DISTINCT FROM 'object' THEN
            RAISE EXCEPTION 'GO_PLAY_WALLET_DOCUMENT_INVALID' USING ERRCODE = '22023';
        END IF;
        RETURN jsonb_build_object('wallet', v_document #> '{wallet,value}', 'revision', v_revision, 'created', false);
    END IF;
    INSERT INTO public.goplay_user_documents (user_id, document_type, document, revision, updated_at)
    VALUES (v_user_id, 'wallet', jsonb_build_object('schemaVersion', 1, 'wallet', jsonb_build_object(
        'value', public.goplay_wallet_sanitize_seed(p_initial_wallet, v_user_id, v_today, v_now_ms),
        'updatedAt', v_now_ms, 'updatedBy', v_user_id::text)), 1, clock_timestamp())
    ON CONFLICT (user_id, document_type) DO NOTHING;
    SELECT document, revision INTO v_document, v_revision FROM public.goplay_user_documents
    WHERE user_id = v_user_id AND document_type = 'wallet' FOR UPDATE;
    IF jsonb_typeof(v_document #> '{wallet,value}') IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'GO_PLAY_WALLET_DOCUMENT_INVALID' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('wallet', v_document #> '{wallet,value}', 'revision', v_revision, 'created', false);
END;
$$;
REVOKE ALL ON FUNCTION public.goplay_wallet_bootstrap(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.goplay_wallet_bootstrap(uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.goplay_wallet_apply(
    p_expected_user_id uuid, p_operation_id uuid, p_action text, p_payload jsonb,
    p_initial_wallet jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_document jsonb;
    v_wallet jsonb;
    v_original_wallet jsonb;
    v_revision bigint;
    v_result jsonb;
    v_receipt jsonb;
    v_receipt_type text;
    v_now timestamptz := clock_timestamp();
    v_now_ms numeric := floor(extract(epoch FROM clock_timestamp()) * 1000);
    v_today date := (clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
    v_wallet_day date;
    v_stage integer;
    v_amount integer;
    v_cost integer;
    v_balance integer;
    v_bonus integer;
    v_reward integer;
    v_profile_key text;
    v_profile jsonb;
    v_profiles jsonb;
    v_code_hash text;
    v_reward_type text;
    v_next_refill numeric;
BEGIN
    IF v_user_id IS NULL OR p_expected_user_id IS DISTINCT FROM v_user_id THEN
        RAISE EXCEPTION 'GO_PLAY_AUTH_REQUIRED' USING ERRCODE = '42501';
    END IF;
    IF p_action IS NULL OR p_action NOT IN ('refresh', 'consume', 'claim_daily', 'redeem') THEN
        RAISE EXCEPTION 'GO_PLAY_INVALID_WALLET_ACTION' USING ERRCODE = '22023';
    END IF;
    IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' OR pg_column_size(p_payload) > 16384 THEN
        RAISE EXCEPTION 'GO_PLAY_INVALID_WALLET_PAYLOAD' USING ERRCODE = '22023';
    END IF;
    IF p_action <> 'refresh' AND p_operation_id IS NULL THEN
        RAISE EXCEPTION 'GO_PLAY_OPERATION_ID_REQUIRED' USING ERRCODE = '22023';
    END IF;
    SELECT document, revision INTO v_document, v_revision FROM public.goplay_user_documents
    WHERE user_id = v_user_id AND document_type = 'wallet' FOR UPDATE;
    IF NOT FOUND THEN
        INSERT INTO public.goplay_user_documents (user_id, document_type, document, revision, updated_at)
        VALUES (v_user_id, 'wallet', jsonb_build_object('schemaVersion', 1, 'wallet', jsonb_build_object(
            'value', public.goplay_wallet_sanitize_seed(p_initial_wallet, v_user_id, v_today, v_now_ms),
            'updatedAt', v_now_ms, 'updatedBy', v_user_id::text)), 1, v_now)
        ON CONFLICT (user_id, document_type) DO NOTHING;
        SELECT document, revision INTO v_document, v_revision FROM public.goplay_user_documents
        WHERE user_id = v_user_id AND document_type = 'wallet' FOR UPDATE;
    END IF;
    IF jsonb_typeof(v_document #> '{wallet,value}') IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'GO_PLAY_WALLET_DOCUMENT_INVALID' USING ERRCODE = '22023';
    END IF;

    IF p_operation_id IS NOT NULL THEN
        SELECT result, operation_type INTO v_receipt, v_receipt_type FROM public.goplay_wallet_operation_receipts
        WHERE user_id = v_user_id AND operation_id = p_operation_id;
        IF FOUND THEN
            IF v_receipt_type <> p_action THEN RAISE EXCEPTION 'GO_PLAY_OPERATION_ID_REUSED' USING ERRCODE = '22023'; END IF;
            RETURN jsonb_build_object('ok', true, 'duplicate', true, 'result', v_receipt,
                'wallet', v_document #> '{wallet,value}', 'revision', v_revision);
        END IF;
    END IF;

    v_wallet := v_document #> '{wallet,value}';
    v_original_wallet := v_wallet;
    BEGIN v_wallet_day := NULLIF(v_wallet->>'day', '')::date; EXCEPTION WHEN OTHERS THEN v_wallet_day := NULL; END;
    IF v_wallet_day IS NULL OR v_wallet_day < v_today THEN
        v_wallet := jsonb_set(v_wallet, '{day}', to_jsonb(v_today::text), true);
        v_wallet := jsonb_set(v_wallet, '{balance}', '0'::jsonb, true);
        v_wallet := jsonb_set(v_wallet, '{stage}', '0'::jsonb, true);
        v_wallet := jsonb_set(v_wallet, '{nextRefillAt}', '0'::jsonb, true);
    END IF;
    v_stage := LEAST(2, GREATEST(0, public.goplay_wallet_clamped_int(v_wallet->'stage', 0, 0, 2)));
    v_next_refill := public.goplay_wallet_clamped_numeric(v_wallet->'nextRefillAt', 0, 0, 9999999999999);
    IF v_next_refill > 0 AND v_next_refill <= v_now_ms AND v_stage < 2 THEN
        v_wallet := jsonb_set(v_wallet, '{balance}', to_jsonb(public.goplay_wallet_clamped_int(v_wallet->'balance', 0, 0, 1000000) + 5), true);
        v_stage := v_stage + 1;
        v_wallet := jsonb_set(v_wallet, '{stage}', to_jsonb(v_stage), true);
        v_wallet := jsonb_set(v_wallet, '{nextRefillAt}', '0'::jsonb, true);
    ELSIF v_stage >= 2 AND v_next_refill <> 0 THEN
        v_wallet := jsonb_set(v_wallet, '{nextRefillAt}', '0'::jsonb, true);
    END IF;
    v_profile_key := 'user:auth:' || v_user_id::text;
    v_profiles := CASE WHEN jsonb_typeof(v_wallet->'dailyLoginProfiles') = 'object' THEN v_wallet->'dailyLoginProfiles' ELSE '{}'::jsonb END;
    v_profile := CASE WHEN jsonb_typeof(v_profiles->v_profile_key) = 'object' THEN v_profiles->v_profile_key ELSE '{}'::jsonb END;

    IF p_action = 'consume' AND (v_wallet->>'unlimitedForever' = 'true' OR public.goplay_wallet_clamped_numeric(v_wallet->'unlimitedUntil', 0, 0, 9999999999999) > v_now_ms) THEN
        v_result := jsonb_build_object('ok', true, 'unlimited', true);
    ELSIF p_action = 'consume' THEN
        v_cost := public.goplay_wallet_clamped_int(p_payload->'amount', 1, 1, 1000);
        v_balance := public.goplay_wallet_clamped_int(v_wallet->'balance', 0, 0, 1000000);
        v_bonus := public.goplay_wallet_clamped_int(v_wallet->'bonus', 0, 0, 1000000);
        v_reward := public.goplay_wallet_clamped_int(v_profile->'rewardBalance', 0, 0, 1000000);
        IF v_balance + v_bonus + v_reward < v_cost THEN
            v_result := jsonb_build_object('ok', false, 'reason', 'insufficient');
        ELSE
            v_amount := LEAST(v_balance, v_cost); v_balance := v_balance - v_amount; v_cost := v_cost - v_amount;
            v_amount := LEAST(v_reward, v_cost); v_reward := v_reward - v_amount; v_cost := v_cost - v_amount;
            v_bonus := GREATEST(0, v_bonus - v_cost);
            v_wallet := jsonb_set(v_wallet, '{balance}', to_jsonb(v_balance), true);
            v_wallet := jsonb_set(v_wallet, '{bonus}', to_jsonb(v_bonus), true);
            v_profile := jsonb_set(v_profile, '{rewardBalance}', to_jsonb(v_reward), true);
            v_profiles := jsonb_set(v_profiles, ARRAY[v_profile_key], v_profile, true);
            v_wallet := jsonb_set(v_wallet, '{dailyLoginProfiles}', v_profiles, true);
            v_result := jsonb_build_object('ok', true, 'amount', public.goplay_wallet_clamped_int(p_payload->'amount', 1, 1, 1000));
            IF COALESCE(v_profile->>'lastClaimDate', '') = v_today::text AND v_reward = 0 AND v_balance = 0
               AND public.goplay_wallet_clamped_numeric(v_wallet->'nextRefillAt', 0, 0, 9999999999999) = 0 AND v_stage < 2 THEN
                v_wallet := jsonb_set(v_wallet, '{nextRefillAt}', to_jsonb(v_now_ms + CASE WHEN v_stage = 0 THEN 5400000 ELSE 7200000 END), true);
            END IF;
        END IF;
    ELSIF p_action = 'claim_daily' THEN
        IF COALESCE(v_profile->>'lastClaimDate', '') = v_today::text THEN
            v_result := jsonb_build_object('ok', false, 'reason', 'already_claimed');
        ELSE
            v_amount := CASE WHEN COALESCE(v_profile->>'lastClaimDate', '') = (v_today - 1)::text
                THEN public.goplay_wallet_clamped_int(v_profile->'streak', 0, 0, 10000000) + 1 ELSE 1 END;
            v_profile := jsonb_set(v_profile, '{streak}', to_jsonb(v_amount), true);
            v_profile := jsonb_set(v_profile, '{totalLogins}', to_jsonb(public.goplay_wallet_clamped_int(v_profile->'totalLogins', 0, 0, 10000000) + 1), true);
            v_profile := jsonb_set(v_profile, '{lastClaimDate}', to_jsonb(v_today::text), true);
            v_profile := jsonb_set(v_profile, '{rewardBalance}', to_jsonb(public.goplay_wallet_clamped_int(v_profile->'rewardBalance', 0, 0, 1000000) + 10), true);
            v_profile := jsonb_set(v_profile, '{claimDates}', COALESCE(v_profile->'claimDates', '[]'::jsonb) || to_jsonb(v_today::text), true);
            v_profiles := jsonb_set(v_profiles, ARRAY[v_profile_key], v_profile, true);
            v_wallet := jsonb_set(v_wallet, '{dailyLoginProfiles}', v_profiles, true);
            v_result := jsonb_build_object('ok', true, 'amount', 10);
        END IF;
    ELSIF p_action = 'redeem' THEN
        IF public.goplay_wallet_clamped_numeric(v_wallet->'lockedUntil', 0, 0, 9999999999999) > v_now_ms THEN
            v_result := jsonb_build_object('ok', false, 'reason', 'locked',
                'seconds', ceil((public.goplay_wallet_clamped_numeric(v_wallet->'lockedUntil', 0, 0, 9999999999999) - v_now_ms) / 1000));
        ELSE
            v_code_hash := lower(COALESCE(p_payload->>'codeHash', ''));
            SELECT reward_type INTO v_reward_type FROM public.goplay_wallet_codes WHERE code_hash = v_code_hash;
            IF v_reward_type IS NULL THEN
                v_amount := public.goplay_wallet_clamped_int(v_wallet->'wrong', 0, 0, 4) + 1;
                IF v_amount >= 5 THEN
                    v_wallet := jsonb_set(v_wallet, '{wrong}', '0'::jsonb, true);
                    v_wallet := jsonb_set(v_wallet, '{lockedUntil}', to_jsonb(v_now_ms + 60000), true);
                ELSE
                    v_wallet := jsonb_set(v_wallet, '{wrong}', to_jsonb(v_amount), true);
                END IF;
                v_result := jsonb_build_object('ok', false, 'reason', 'invalid_code');
            ELSIF v_reward_type <> 'INF' AND COALESCE(v_wallet->'used', '[]'::jsonb) ? v_code_hash THEN
                v_result := jsonb_build_object('ok', false, 'reason', 'already_used');
            ELSIF v_reward_type IN ('5', '10', '25', 'R', 'R25') THEN
                v_amount := CASE v_reward_type WHEN '5' THEN 5 WHEN '10' THEN 10 WHEN '25' THEN 25
                    WHEN 'R' THEN floor(random() * 10)::integer + 1 ELSE floor(random() * 25)::integer + 1 END;
                v_wallet := jsonb_set(v_wallet, '{bonus}', to_jsonb(public.goplay_wallet_clamped_int(v_wallet->'bonus', 0, 0, 1000000) + v_amount), true);
                v_wallet := jsonb_set(v_wallet, '{used}', COALESCE(v_wallet->'used', '[]'::jsonb) || to_jsonb(v_code_hash), true);
                v_wallet := jsonb_set(v_wallet, '{wrong}', '0'::jsonb, true);
                v_result := jsonb_build_object('ok', true, 'amount', v_amount);
            ELSIF v_reward_type = 'U30' THEN
                v_wallet := jsonb_set(v_wallet, '{unlimitedUntil}', to_jsonb(GREATEST(v_now_ms, public.goplay_wallet_clamped_numeric(v_wallet->'unlimitedUntil', 0, 0, 9999999999999)) + 2592000000), true);
                v_wallet := jsonb_set(v_wallet, '{used}', COALESCE(v_wallet->'used', '[]'::jsonb) || to_jsonb(v_code_hash), true);
                v_wallet := jsonb_set(v_wallet, '{wrong}', '0'::jsonb, true);
                v_result := jsonb_build_object('ok', true, 'amount', 0, 'super', true);
            ELSIF v_reward_type = 'INF' THEN
                v_wallet := jsonb_set(v_wallet, '{unlimitedForever}', 'true'::jsonb, true);
                v_wallet := jsonb_set(v_wallet, '{wrong}', '0'::jsonb, true);
                v_result := jsonb_build_object('ok', true, 'amount', 0, 'super', true);
            ELSIF v_reward_type = 'ZERO' THEN
                v_wallet := jsonb_set(v_wallet, '{unlimitedUntil}', '0'::jsonb, true);
                v_wallet := jsonb_set(v_wallet, '{unlimitedForever}', 'false'::jsonb, true);
                v_wallet := jsonb_set(v_wallet, '{balance}', '0'::jsonb, true);
                v_wallet := jsonb_set(v_wallet, '{bonus}', '0'::jsonb, true);
                v_wallet := jsonb_set(v_wallet, '{stage}', '2'::jsonb, true);
                v_wallet := jsonb_set(v_wallet, '{nextRefillAt}', '0'::jsonb, true);
                v_profile := jsonb_set(v_profile, '{rewardBalance}', '0'::jsonb, true);
                v_profile := jsonb_set(v_profile, '{lastClaimDate}', to_jsonb(v_today::text), true);
                v_profiles := jsonb_set(v_profiles, ARRAY[v_profile_key], v_profile, true);
                v_wallet := jsonb_set(v_wallet, '{dailyLoginProfiles}', v_profiles, true);
                v_wallet := jsonb_set(v_wallet, '{used}', COALESCE(v_wallet->'used', '[]'::jsonb) || to_jsonb(v_code_hash), true);
                v_wallet := jsonb_set(v_wallet, '{wrong}', '0'::jsonb, true);
                v_result := jsonb_build_object('ok', true, 'amount', 0, 'zero', true);
            END IF;
        END IF;
    ELSE
        v_result := jsonb_build_object('ok', true);
    END IF;

    IF v_wallet IS DISTINCT FROM v_original_wallet THEN
        v_document := jsonb_set(v_document, '{wallet}', jsonb_build_object(
            'value', v_wallet, 'updatedAt', v_now_ms, 'updatedBy', v_user_id::text), true);
        UPDATE public.goplay_user_documents SET document = v_document, revision = revision + 1, updated_at = v_now
        WHERE user_id = v_user_id AND document_type = 'wallet' RETURNING revision INTO v_revision;
    END IF;
    IF p_operation_id IS NOT NULL AND p_action <> 'refresh' THEN
        INSERT INTO public.goplay_wallet_operation_receipts (user_id, operation_id, operation_type, result)
        VALUES (v_user_id, p_operation_id, p_action, v_result) ON CONFLICT (user_id, operation_id) DO NOTHING;
    END IF;
    RETURN jsonb_build_object('ok', true, 'duplicate', false, 'result', v_result,
        'wallet', v_wallet, 'revision', v_revision);
END;
$$;
REVOKE ALL ON FUNCTION public.goplay_wallet_apply(uuid, uuid, text, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.goplay_wallet_apply(uuid, uuid, text, jsonb, jsonb) TO authenticated;

-- Clientes antigos não podem mais usar latest-writer-wins para a carteira.
CREATE OR REPLACE FUNCTION public.goplay_merge_user_document(
    p_expected_user_id uuid, p_document_type text, p_document jsonb
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_user_id uuid := auth.uid(); v_document jsonb;
BEGIN
    IF v_user_id IS NULL OR p_expected_user_id IS DISTINCT FROM v_user_id THEN
        RAISE EXCEPTION 'GO_PLAY_AUTH_REQUIRED' USING ERRCODE = '42501';
    END IF;
    IF p_document_type IS NULL OR p_document_type NOT IN ('history', 'qia', 'wallet', 'preferences') THEN
        RAISE EXCEPTION 'GO_PLAY_INVALID_DOCUMENT_TYPE' USING ERRCODE = '22023';
    END IF;
    IF p_document_type = 'wallet' THEN RAISE EXCEPTION 'GO_PLAY_WALLET_ATOMIC_REQUIRED' USING ERRCODE = '22023'; END IF;
    IF p_document IS NULL OR jsonb_typeof(p_document) <> 'object' OR pg_column_size(p_document) > 4194304 THEN
        RAISE EXCEPTION 'GO_PLAY_INVALID_DOCUMENT' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.goplay_user_documents AS current_document
        (user_id, document_type, document, revision, updated_at)
    VALUES (v_user_id, p_document_type, p_document, 1, clock_timestamp())
    ON CONFLICT (user_id, document_type) DO UPDATE
        SET document = public.goplay_merge_versioned_jsonb(current_document.document, EXCLUDED.document),
            revision = current_document.revision + 1, updated_at = clock_timestamp()
    RETURNING document INTO v_document;
    RETURN v_document;
END;
$$;
REVOKE ALL ON FUNCTION public.goplay_merge_user_document(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.goplay_merge_user_document(uuid, text, jsonb) TO authenticated;
