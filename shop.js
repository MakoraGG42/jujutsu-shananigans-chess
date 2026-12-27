/* =====================================================================
   МАГАЗИН: НАСТРОЙКИ, ПРЕДМЕТЫ И НАВЫКИ — СПИСКИ МОЖНО ДОПОЛНЯТЬ
   ---------------------------------------------------------------------
   Предмет / навык = одна строка-объект. Что делает — описывает desc (это текст в подсказке при наведении).
   Сама механика каждого предмета и навыка прописана в app.js по его id (раздел «МАГАЗИН»).
   kind (как используется):
     'passive'       — предмет, работает сам (пассивный эффект)
     'active'        — нажал на предмет/навык — сработало
     'select'        — выбери СВОЮ фигуру на доске, потом нажми навык (клик или цифра 1-4)
     'target'        — нажми навык, потом выбери цель на доске
     'select-target' — выбери свою фигуру, нажми навык, потом выбери цель (одна фигура целится в другую)
   endsTurn — тратит ли использование ход. cooldown — перезарядка (в твоих ходах).
   ===================================================================== */
const SHOP_RULES = {
  offersPerShelf: 3,      // сколько вариантов на каждой полке витрины
  refreshFullMoves: 8,    // как часто витрина обновляется (в полных ходах)
  maxSkills: 4,           // слотов под навыки
  itemStackMax: 9,        // сколько одинаковых предметов можно держать
  botShopChance: 0.5     // шанс, что бот зайдёт в магазин в свой ход
};

const SHOP_ITEMS = [
  { id: 'boots', name: 'Башмачки', cost: 3, qty: 2, icon: 'png/shop/boots.png', kind: 'active', endsTurn: false, consumable: true, night: true, season: 'autumn',
    desc: 'Только осенью. 2 пары жёлтых резиновых башмачков. Надень на свою фигуру — она не утонет в луже. Ход не тратится.' },
  { id: 'rake', name: 'Грабли', cost: 5, icon: 'png/shop/rake.png', kind: 'active', endsTurn: false, consumable: false, unique: true, cooldown: 3, night: true, season: 'autumn',
    desc: 'Только осенью. Выбери свою фигуру, потом одну кучу листьев на соседней клетке (в любую из 8 сторон): она сгребётся. Уколоться нельзя. Урона нет. Перезарядка 3 хода, ход не тратится.' },
  { id: 'syringe', name: 'Шприц', cost: 0, icon: 'png/shop/syringe.png', kind: 'active', endsTurn: false, consumable: false, unique: true, cooldown: 4, night: true, loot: true,
    desc: 'ЛЕГЕНДАРНЫЙ, выпадает из куч листьев. Выбери свою фигуру, потом направление: тонкий прошивающий удар на 2 клетки, 1 урон каждому врагу на линии (кроме короля). Перезарядка 4 хода, ход не тратится.' },
  { id: 'lamp', name: 'Лампа', cost: 2, icon: 'png/shop/lamp.png', kind: 'active', endsTurn: false, consumable: true, night: true, season: 'winter',
    desc: 'Только зимой. Ставится на пустую клетку рядом с твоей фигурой. Все фигуры в радиусе 2 клеток (и вражеские тоже) не мёрзнут. Лампа светит ночью. Если на неё наступить, она исчезнет. Ход не тратится.' },
  { id: 'indicator', name: 'Индикатор', cost: 2, qty: 2, icon: 'png/shop/indicator.png', kind: 'active', endsTurn: false, consumable: true, night: true,
    desc: '2 заряда за покупку. Днём нажми на предмет и выбери вражескую фигуру: ночью ты будешь её видеть (только её). Ход не тратится.' },
  { id: 'candle', night: true, name: 'Свечи', cost: 1, qty: 3, icon: 'png/shop/candle.png', kind: 'active', endsTurn: false, consumable: true,
    desc: 'За покупку получаешь 3 свечи (можно копить). Нажми на предмет, затем на свою фигуру: ей зажгут свечу. Ночью такая фигура освещает клетки вокруг себя (радиус 1,5). Свеча едет вместе с фигурой и гаснет, когда фигуру съедают. Ход не тратится.' },
  /* еда (food = сколько сытости даёт) и котёл */
  { id: 'potato', name: 'Картошка', cost: 2, food: 4, icon: 'png/shop/potato.png', kind: 'active', endsTurn: false, consumable: true, night: true, desc: 'Нажми, чтобы накормить короля: +4 сытости. Можно положить в котёл.' },
  { id: 'mushroom', name: 'Грибы', cost: 3, food: 6, icon: 'png/shop/mushroom.png', kind: 'active', endsTurn: false, consumable: true, night: true, desc: '+6 сытости. Можно положить в котёл.' },
  { id: 'meat', name: 'Мясо', cost: 4, food: 9, icon: 'png/shop/meat.png', kind: 'active', endsTurn: false, consumable: true, night: true, desc: '+9 сытости. Хороший продукт для котла.' },
  { id: 'chicken', name: 'Жареная курица', cost: 5, food: 14, icon: 'png/shop/chicken.png', kind: 'active', endsTurn: false, consumable: true, night: true, desc: 'Сильная еда: +14 сытости сразу, без готовки.' },
  { id: 'pot', name: 'Котёл', cost: 5, unique: true, icon: 'png/shop/pot.png', kind: 'active', endsTurn: false, consumable: true, night: true,
    desc: 'Поставь рядом со своей фигурой, нажми на него и положи 3 еды. Варится 4 хода, потом забери 2 порции. Наступят — сломается. Зимой кипящий котёл греет соседние клетки.' },
  { id: 'sachok', name: 'Сачок для кристаллов', cost: 0, loot: true, unique: true, icon: 'png/shop/sachok.png', kind: 'active', endsTurn: false, consumable: false, cooldown: 3, night: true, desc: 'Выбери свою фигуру и кристалл в радиусе 2 клеток: сачок заберёт его, ход не тратится. Перезарядка 3.' },
  { id: 'locator', name: 'Кристальный локатор', cost: 0, loot: true, unique: true, icon: 'png/shop/locator.png', kind: 'active', endsTurn: false, consumable: false, night: true, desc: 'Работает сам: ночью ты видишь все кристаллы.' },
  { id: 'soup', name: 'Похлёбка', cost: 0, loot: true, dish: true, food: 8, icon: 'png/shop/soup.png', kind: 'active', endsTurn: false, consumable: true, night: true, desc: 'Блюдо из дешёвых продуктов: +8 сытости.' },
  { id: 'stew', name: 'Жаркое', cost: 0, loot: true, dish: true, food: 12, icon: 'png/shop/stew.png', kind: 'active', endsTurn: false, consumable: true, night: true, desc: 'Блюдо из хороших продуктов: +12 сытости.' },
  { id: 'feast', name: 'Царский пир', cost: 0, loot: true, dish: true, food: 15, icon: 'png/shop/feast.png', kind: 'active', endsTurn: false, consumable: true, night: true, desc: 'Блюдо из дорогих продуктов: +15 сытости.' },
  { id: 'tooth', name: 'Золотой зуб', cost: 5, icon: 'png/shop/tooth.png', kind: 'passive', captureBonus: 1,
    desc: 'Пассивный эффект: +1 монета за каждое взятие фигуры. Можно купить несколько — бонусы складываются.' },
  { id: 'scroll', name: 'Свиток монет', cost: 4, icon: 'png/shop/scroll.png', kind: 'active', endsTurn: false, consumable: true,
    desc: 'Нажми, чтобы использовать: на доске сразу появятся 3 монетки. Одноразовый, ход не тратится.' }
];

const SHOP_SKILLS = [
  { id: 'red', name: 'Reversal Red', cost: 4.5, icon: 'png/shop/red.png', kind: 'select-target', short: 'Красн', range: 3, damage: 3, splash: 1, cooldown: 5, endsTurn: true,
    desc: 'Выбери свою фигуру, нажми навык и выбери вражескую фигуру (кроме короля) не дальше 3 клеток. Красная сфера наносит ей 3 урона, а соседним фигурам (сверху, снизу, слева, справа от цели) — по 1 урону, даже своим. Тратит ход. Перезарядка 5 ходов.' },
  { id: 'blue', name: 'Lapse Blue', cost: 6, icon: 'png/shop/blue.png', kind: 'select-target', short: 'Син', range: 2, throwRange: 3, damage: 2, cooldown: 6, endsTurn: true,
    desc: 'Выбери свою фигуру, нажми навык и выбери вражескую фигуру (кроме короля) не дальше 2 клеток: синяя сила притянет её к тебе. Затем выбери пустую клетку не дальше 3 от твоей фигуры — враг будет брошен туда и получит 2 урона. Тратит ход. Перезарядка 6 ходов.' },
  { id: 'fist', name: 'Divergent Fist', cost: 5, icon: 'png/shop/fist.png', kind: 'select-target', short: 'Кул', range: 1, damage: 2, successDamage: 3, cooldown: 5, ringMs: 350, windowMs: 300, endsTurn: true,
    desc: 'Выбери свою фигуру, нажми навык и выбери соседнюю вражескую фигуру (кроме короля). Начнётся мини-игра: появится круг, нажми навык ещё раз — появится кольцо и сузится до круга за 0.35 с. Нажми навык в момент, когда кольцо совпало с кругом (окно 0.3 с). Успех — Чёрная вспышка: 3 урона, молния, навык НЕ уходит на перезарядку. Провал — синий удар на 2 урона и перезарядка 5 ходов. Ход тратится в любом случае.' },
  { id: 'balls', name: 'Reserve Balls', cost: 5, icon: 'png/shop/balls.png', kind: 'select-target', short: 'Шар', range: 3, bounceRange: 2, damage: 2, cooldown: 5, endsTurn: true,
    desc: 'Выбери свою фигуру, нажми навык и выбери вражескую фигуру (кроме короля) не дальше 3 клеток. Металлический шарик наносит ей 2 урона и отскакивает от неё в ближайшую вражескую фигуру в радиусе 2 клеток, нанося ещё 2 урона. Тратит ход. Перезарядка 5 ходов.' },
  { id: 'rage', name: 'Blind Rage', cost: 9, icon: 'png/shop/rage.png', kind: 'select', short: 'Яр', cooldown: 7, endsTurn: true,
    flightMs: 3000, hitCooldownMs: 900, tickMs: 110, damageSteps: [[0, 1], [3, 2], [6, 3]], extraEvery: 10,
    desc: 'Выбери свою фигуру (не короля) и нажми навык: она рвётся на 1 клетку вперёд. Если спереди пустая клетка — просто рывок. Если там вражеская фигура (не король) — вы сталкиваетесь, твоя фигура хватает врага, и вы летаете 3 секунды за мышкой. Каждое новое столкновение с другой фигурой даёт 1 очко (одну и ту же фигуру можно задеть повторно не чаще раза в 0.9 с). Очки в урон: 0-2 → 1, 3-5 → 2, 6+ → 3, и ещё +1 за каждые 10 очков сверх 6. Потом обе фигуры приземляются на ближайшие свободные клетки, а схваченный враг получает урон. Тратит ход. Перезарядка 7 ходов.' },
  { id: 'soul', name: 'Soul Strike', cost: 8, icon: 'png/shop/soul.png', kind: 'select-target', short: 'Душа', range: 1, delay: 2, knockback: 3, hitDamage: 3, wallDamage: 1, fallDamage: 1, cooldown: 9, endsTurn: false,
    desc: 'Выбери свою фигуру, нажми навык и выбери соседнюю клетку (куда будет удар, например вперёд). Ход НЕ тратится: фигура делает замах, и ты можешь ходить дальше. Удар случится после твоего ВТОРОГО хода (счётчик на метке): твой ход, ход врага, твой ход — и сразу удар в ту же сторону от того места, где фигура стоит. Кто в клетке — свой или чужой — получает 3 урона и отлетает на 3 клетки. Врезался в стену — ещё 1 урон. Упал на другую фигуру — та получает 1 урон, а упавший отскакивает на соседнюю свободную клетку (если и там фигура — повторяется). Король урон не получает, но отлетать может. Перезарядка ячейки 9 ходов.' },
  { id: 'sfire', name: 'Soul Fire', cost: 6, icon: 'png/shop/sfire.png', kind: 'select-target', short: 'Огонь', damage: 2, lastDamage: 1, cooldown: 6, endsTurn: true,
    desc: 'Выбери свою фигуру, нажми навык и выбери одну из 8 сторон (соседнюю клетку). Туда летят 3 выстрела: два зелёных (считаются одним выстрелом) бьют первую фигуру на линии на 2 урона, а третий, фиолетовый, — это новый выстрел в ту же сторону: он бьёт на 1 урон первую фигуру на линии на тот момент. Если от зелёных фигура погибла, фиолетовый достанется той, что стоит за ней; если выжила — ей же. Огонь не щадит и своих. Король урон не получает. Тратит ход. Перезарядка 6 ходов.' },
  { id: 'thrust', name: 'Thrust', cost: 4, icon: 'png/shop/thrust.png', kind: 'select-target', short: 'Пинок', damage: 1, cooldown: 5, endsTurn: false,
    desc: 'Выбери свою фигуру, нажми навык и выбери вражескую фигуру (кроме короля) на соседней клетке (в том числе по диагонали). Твоя фигура пинает её: 1 урон, фиолетовый эффект. Ход НЕ тратится. Перезарядка 5 ходов.' },
  { id: 'slash', name: 'Resolute Slash', cost: 7, icon: 'png/shop/slash.png', kind: 'select-target', short: 'Рез', damage: 2, blackDamage: 3, windowMs: 800, cooldown: 6, endsTurn: true,
    desc: 'Выбери свою фигуру, нажми навык и выбери любую соседнюю пустую клетку (8 сторон): фигура мгновенно телепортируется туда (размытие) и рубит мечом следующую клетку по тому же направлению — 2 урона, розовые эффекты. НО в короткое окно после телепорта (подсвеченные клетки и сужающееся кольцо) можно кликнуть ещё одну соседнюю клетку: удар отменяется, фигура телепортируется туда и бьёт уже в новом направлении на 3 урона чёрной молнией. Больше двух телепортов нельзя. Бьёт и своих, король урон не получает. Тратит ход. Перезарядка 6 ходов.' }
];
