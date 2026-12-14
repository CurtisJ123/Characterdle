// Static examples only. The cards never need today's answers or the full catalogs.
function character(name: string, show: 'got' | 'hotd' | 'akotsk', slug: string, house: string[], lastSeason: number) {
  const folder = show === 'got' ? 'GOTCharacterImages' : `prequels/${show}`;
  return { name, show, image: `/images/${folder}/${slug}.webp`, house, lastSeason };
}

const aegonII = character('Aegon II', 'hotd', 'aegon-ii-targaryen', ['House Targaryen', 'House Hightower'], 3);
const aemond = character('Aemond', 'hotd', 'aemond-targaryen', ['House Targaryen', 'House Hightower'], 3);
const alicent = character('Alicent', 'hotd', 'alicent-hightower', ['House Hightower', 'House Targaryen'], 3);
const arya = character('Arya', 'got', 'arya-stark', ['House Stark'], 8);
const baelor = character('Baelor', 'akotsk', 'baelor-targaryen', ['House Targaryen'], 1);
const brienne = character('Brienne', 'got', 'brienne-of-tarth', ['House Tarth'], 8);
const corlys = character('Corlys', 'hotd', 'corlys-velaryon', ['House Velaryon'], 3);
const criston = character('Criston', 'hotd', 'criston-cole', ['House Cole'], 3);
const daemon = character('Daemon', 'hotd', 'daemon-targaryen', ['House Targaryen', 'City Watch'], 3);
const daenerys = character('Daenerys', 'got', 'daenerys-targaryen', ['House Targaryen', 'Dothraki'], 8);
const dunk = character('Dunk', 'akotsk', 'duncan-the-tall', ['Lowborn'], 1);
const egg = character('Egg', 'akotsk', 'aegon-targaryen-egg', ['House Targaryen'], 1);
const helaena = character('Helaena', 'hotd', 'helaena-targaryen', ['House Targaryen', 'House Hightower'], 3);
const jaime = character('Jaime', 'got', 'jaime-lannister', ['House Lannister'], 8);
const jon = character('Jon', 'got', 'jon-snow', ['House Stark', 'House Targaryen', 'Bastard'], 8);
const lyonel = character('Lyonel', 'akotsk', 'lyonel-baratheon', ['House Baratheon'], 1);
const maekar = character('Maekar', 'akotsk', 'maekar-targaryen', ['House Targaryen'], 1);
const ned = character('Ned', 'got', 'eddard-stark', ['House Stark'], 1);
const oberyn = character('Oberyn', 'got', 'oberyn-martell', ['House Martell'], 4);
const rhaenyra = character('Rhaenyra', 'hotd', 'rhaenyra-targaryen', ['House Targaryen', 'House Velaryon'], 3);
const tanselle = character('Tanselle', 'akotsk', 'tanselle', ['Lowborn'], 1);
const tyrion = character('Tyrion', 'got', 'tyrion-lannister', ['House Lannister'], 8);
const tywin = character('Tywin', 'got', 'tywin-lannister', ['House Lannister'], 4);

export const gameExamples = {
  // Newest first, like the board. The middle guess must fit every clue from the bottom row.
  character: [
    [daemon, dunk, tywin],
    [alicent, tanselle, arya],
    [daenerys, helaena, tanselle],
    [egg, aegonII, tyrion],
    [jon, aemond, dunk],
    [ned, baelor, corlys],
    [lyonel, daemon, jaime],
    [rhaenyra, tanselle, brienne],
    [maekar, aemond, oberyn],
    [jaime, criston, egg],
  ],
  // Each entry preserves the original quote, split at a natural line break.
  quote: [
    ['You know nothing,', 'Jon Snow.'],
    ['The things I do', 'for love...'],
    ['Power...', 'is power.'],
    ['A man needs', 'a name.'],
    ['Dracarys!'],
    ['We do not', 'kneel.'],
    ['My watch', 'is ended.'],
    ['Hold the door.'],
    ['I choose', 'violence.'],
    ['Promise me,', 'Ned.'],
  ],
  // Three events from the same archived puzzle, with only the first in its correct slot.
  episode_ladder: [
    [ // #82 Impossible
      ['bran-stark', 'Bran and Meera reach Castle Black.'],
      ['theon-greyjoy', 'Theon meets Jon on Dragonstone.'],
      ['jon-snow', 'Jon leaves Winterfell for Dragonstone.'],
    ],
    [ // #16 Easy
      ['shireen-baratheon', 'Davos gives Shireen a carved wooden stag.'],
      ['tommen-baratheon', 'Tommen abolishes trial by combat.'],
      ['euron-greyjoy', 'Euron wins the kingsmoot.'],
    ],
    [ // #16 Hard
      ['yara-greyjoy', 'Daenerys and Yara form an alliance.'],
      ['brienne-of-tarth', 'Jaime knights Brienne.'],
      ['sansa-stark', 'Sansa discovers Arya\'s collection of faces.'],
    ],
    [ // #32 Expert
      ['nymeria', 'Nymeria bites Joffrey.'],
      ['robb-stark', 'Robb captures Jaime at the Whispering Wood.'],
      ['lysa-arryn', 'Lysa confines Tyrion to a sky cell.'],
    ],
    [ // #59 Impossible
      ['jojen-reed', 'Bran meets Jojen and Meera.'],
      ['jaime-lannister', 'Jaime gives his bathtub monologue to Brienne.'],
      ['tyrion-lannister', 'Tywin appoints Tyrion Master of Coin.'],
    ],
    [ // #85 Medium
      ['bronn', 'Bronn defeats Vardis and wins Tyrion\'s freedom.'],
      ['jaqen-h-ghar', 'Jaqen helps Arya escape from Harrenhal.'],
      ['shae', 'Tyrion meets Shae.'],
    ],
    [ // #4 Expert
      ['arya-stark', 'Arya reaches the House of Black and White.'],
      ['daenerys-targaryen', 'Daenerys escapes the arena on Drogon\'s back.'],
      ['cersei-lannister', 'The High Sparrow has Cersei imprisoned.'],
    ],
    [ // #91 Expert
      ['daenerys-targaryen', 'Daenerys decides to stay and rule Meereen.'],
      ['arya-stark', 'Arya reaches the House of Black and White.'],
      ['oberyn-martell', 'Oberyn wounds Gregor and demands he confess.'],
    ],
    [ // #42 Expert
      ['tyrion-lannister', 'Tyrion sends Janos Slynt to the Night\'s Watch.'],
      ['jon-snow', 'Jon joins Qhorin\'s scouting party.'],
      ['balon-greyjoy', 'Balon reveals his plan to invade the North.'],
    ],
    [ // #80 Impossible
      ['tyrion-lannister', 'Tyrion leads the attack to defend the gate.'],
      ['mance-rayder', 'Mance orders Tormund\'s party to climb the Wall.'],
      ['jojen-reed', 'Bran meets Jojen and Meera.'],
    ],
  ],
} as const;
