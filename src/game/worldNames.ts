// The 60 kinds of world (planet/worlds.js), so a planet can be named before it's drawn.
// Each one: its name, its family, and which family's eight stages it grows through.
export const FAMILIES = ['Living', 'Ice', 'Desert', 'Fire', 'Gas giant', 'Crystal', 'Strange', 'Rare'];
export const WORLDS: [name: string, family: number, stages: number][] = [["Garden",0,0],["Ocean",0,0],["Jungle",0,0],["Meadow",0,0],["Maple",0,0],["Bloom",0,0],["Lagoon",0,0],["Lavender",0,0],["Marsh",0,0],["Terrace",0,0],["Savanna",0,0],["Mossy",0,0],["Frost",1,1],["Floe",1,1],["Snowdrift",1,1],["Glacier",1,1],["Tundra",1,1],["Icicle",1,1],["Dune",2,2],["Canyon",2,2],["Terracotta",2,2],["Oasis",2,2],["Salt",2,2],["Crater",2,2],["Ember",3,3],["Magma",3,3],["Ash",3,3],["Sunstone",3,3],["Basalt",3,3],["Geyser",3,3],["Opal",4,4],["Storm",4,4],["Peach",4,4],["Mint",4,4],["Candy",4,4],["Vortex",4,4],["Nimbus",4,4],["Amethyst",5,5],["Rose quartz",5,5],["Jade",5,5],["Marble",5,5],["Prism",5,5],["Shard",5,5],["Mushroom",6,6],["Coral",6,6],["Honeycomb",6,6],["Cotton",6,6],["Patchwork",6,6],["Yarn",6,6],["Cake",6,6],["Dragon",6,6],["Posy",6,6],["Bubblegum",6,6],["Shell",6,6],["Pearl",7,5],["Bubble",7,0],["Twin",7,0],["Galaxy",7,4],["Geode",7,5],["Nightbloom",7,0]];

/** What each family's eight stages are called. */
export const STAGES: string[][] = [
  ['Dust', 'Molten', 'Bare rock', 'First water', 'Air and clouds', 'Life', 'Lights', 'Finished'],
  ['Frost dust', 'Snowball', 'Frozen shell', 'First cracks', 'Ice sheets', 'Snow clouds', 'Northern lights', 'Finished'],
  ['Sand dust', 'Molten', 'Bare rock', 'First colours', 'Painted land', 'Dust clouds', 'Campfires', 'Finished'],
  ['Ember dust', 'Molten', 'Black crust', 'Lava springs', 'Lava rivers', 'Ash clouds', 'Night glow', 'Finished'],
  ['Star dust', 'Small core', 'Haze', 'First bands', 'Storms', 'The great eye', 'Lightning', 'Finished'],
  ['Violet dust', 'Molten', 'Dull rock', 'First crystals', 'Crystal fields', 'All crystal', 'Inner light', 'Finished'],
  ['Seed dust', 'The seed', 'Soft soil', 'First sprouts', 'Spreading', 'In full bloom', 'Glowing spores', 'Finished'],
];

// The same luck as in worlds.js, down to the bit.
export const hash = (text: string): [number, number] => {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a >>> 0, b >>> 0];
};
export const luck = ([a, b]: [number, number]): (() => number) => {
  let c = 0x9e3779b9;
  let d = 1;
  const next = () => {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (a + b | 0) + d | 0;
    d = d + 1 | 0;
    a = b ^ b >>> 9;
    b = c + (c << 3) | 0;
    c = (c << 21 | c >>> 11);
    c = c + t | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next();
  return next;
};
const NAME = [['Lu', 'Mi', 'Or', 'Ne', 'Sa', 'Vi', 'Ae', 'Po', 'Ki', 'Zo', 'E', 'U', 'Ta', 'Bo', 'Fe', 'Io', 'Ya', 'Ru'], ['ra', 'lo', 'ne', 'mi', 'va', 'be', 'li', 'su', 'no', 'pi', 'do', 'wa', 'ke', 'lu'], ['', '', 'ra', 'lis', 'na', 'ven', 'mo', 'ris', 'bel', 'to', 'wen', 'ka']];
const CHANCES = [30, 11, 11, 10, 11, 10, 13, 4];

/** The name and kind of world that a planet's word grows into. */
export function worldOf(word: string): { name: string; type: number; world: string; stages: string[] } {
  const r = luck(hash(word.trim().toLowerCase()));
  const one = <T,>(list: T[]) => list[Math.floor(r() * list.length)];
  const name = one(NAME[0]) + one(NAME[1]) + one(NAME[2]);
  let q = r() * 100;
  let fam = 0;
  while (fam < 7 && q >= CHANCES[fam]) q -= CHANCES[fam++];
  const type = one(WORLDS.map((_, i) => i).filter((i) => WORLDS[i][1] === fam));
  return { name, type, world: WORLDS[type][0], stages: STAGES[WORLDS[type][2]] };
}

/** What probes can find: a short name, its name at each of its three sizes, and 1 if it hangs in the sky. (planet/finds.js) */
export const FINDS: Record<string, [short: string, one: string, two: string, three: string, sky: number]> = {
  village: ["Village","A few huts","A village","A town",0],
  lighthouse: ["Lighthouse","A little lighthouse","A tall lighthouse","A great lighthouse",0],
  harbour: ["Harbour","A little jetty","A harbour","A busy harbour",0],
  castle: ["Castle","A lonely tower","A castle","A palace",0],
  mills: ["Windmills","A windmill","Three windmills","A row of windmills",0],
  observatory: ["Observatory","A stargazer’s dome","An observatory","A sky school",0],
  dome: ["Glass garden","A glass garden","Two glass gardens","A garden city",0],
  treehouse: ["Treehouse","A treehouse","Two treehouses","A treetop village",0],
  ruins: ["Temple","Old ruins","A lost temple","A great temple",0],
  pyramids: ["Pyramids","A small pyramid","Two pyramids","Great pyramids",0],
  camp: ["Camp","A tent and a fire","A camp","A big camp",0],
  dish: ["Listening dish","A listening dish","Two listening dishes","A listening station",0],
  train: ["Train","A toy train","A longer train","A grand railway",0],
  fair: ["Fair","A Ferris wheel","A small fair","A grand fair",0],
  parasols: ["Beach","A beach umbrella","A sunny beach","A busy beach",0],
  kites: ["Kites","A kite","Three kites","A kite festival",0],
  maze: ["Maze","A small maze","A hedge maze","A great maze",0],
  boats: ["Boats","Two little boats","Sailing boats","A regatta",0],
  submarine: ["Submarine","A little submarine","Two submarines","A submarine crew",0],
  balloons: ["Balloons","A hot-air balloon","Three balloons","A balloon festival",0],
  airship: ["Airship","An airship","Two airships","An airship fleet",0],
  rover: ["Rover","A little rover","Two rovers","A rover team",0],
  sheep: ["Sheep","Three sheep","A flock of sheep","A big flock",0],
  penguins: ["Penguins","Two penguins","A penguin family","A penguin colony",0],
  camels: ["Camels","A camel","A caravan","A long caravan",0],
  longneck: ["Long-neck","A baby long-neck","A gentle long-neck","A long-neck family",0],
  snails: ["Snails","A giant snail","Two giant snails","A snail parade",0],
  blobs: ["Blobs","A cheerful blob","Three blobs","A blob party",0],
  crabs: ["Crabs","A shy crab","A few crabs","A crab parade",0],
  turtles: ["Turtles","A sea turtle","Two sea turtles","A turtle family",0],
  whales: ["Whales","A lone whale","Two whales","A family of whales",0],
  serpent: ["Sea serpent","A shy sea serpent","A long sea serpent","Two sea serpents",0],
  jellies: ["Jellies","Two floating jellies","Floating jellies","A glowing swarm",0],
  rays: ["Sky rays","A sky ray","Three sky rays","A school of sky rays",0],
  birds: ["Birds","A few birds","A flock of birds","A sky full of birds",0],
  egg: ["Egg","A mysterious egg","A cracked egg","A baby dragon",0],
  tree: ["Great tree","A curious sapling","A great tree","The oldest tree",0],
  mushrooms: ["Mushrooms","Giant mushrooms","A mushroom grove","A mushroom forest",0],
  flowers: ["Flowers","A flower patch","Flower fields","A sea of flowers",0],
  cacti: ["Cactus garden","A flowering cactus","A cactus garden","A cactus forest",0],
  coral: ["Coral","A coral patch","A coral garden","A great reef",0],
  lake: ["Lake","A hidden pond","A lake","A great lake",0],
  springs: ["Hot springs","A warm spring","Hot springs","Steaming springs",0],
  falls: ["Waterfall","A little waterfall","A waterfall","A great waterfall",0],
  volcano: ["Volcano","A baby volcano","A volcano","A mighty volcano",0],
  island: ["Island","A new islet","A new island","An island with palms",0],
  crystals: ["Crystal peaks","A crystal spire","Crystal peaks","A crystal crown",0],
  geode: ["Geode","A small geode","An open geode","A giant geode",0],
  arch: ["Stone arch","A stone arch","Two stone arches","A row of arches",0],
  skyland: ["Floating islands","A floating island","Two floating islands","Floating islands",0],
  cloudcity: ["Cloud city","A cloud house","A cloud village","A cloud city",0],
  rainbow: ["Rainbow","A small rainbow","A rainbow","A double rainbow",0],
  stones: ["Stone circle","Standing stones","A stone circle","A glowing circle",0],
  faces: ["Stone faces","A stone face","Three stone faces","A row of stone faces",0],
  fossil: ["Fossil","A strange bone","A buried skeleton","A giant skeleton",0],
  gate: ["Star gate","A strange gate","A humming gate","A star gate",0],
  floating: ["Floating stones","Floating stones","A ring of stones","A stone halo",0],
  lanterns: ["Lanterns","Floating lanterns","A lantern trail","A lantern festival",0],
  snowmen: ["Snowmen","A snowman","Three snowmen","A snowman party",0],
  comet: ["Comet","A comet","A bright comet","Three comets",1],
  moon: ["New moon","A tiny new moon","A new moon","A big new moon",1],
  aurora: ["Northern lights","Faint northern lights","Northern lights","A crown of northern lights",1],
  station: ["Space station","A little satellite","A space station","A great space station",1],
  meteors: ["Shooting stars","A shooting star","Shooting stars","A meteor shower",1],
  sun: ["Tiny sun","A tiny sun","A small sun","A second sun",1],
  belt: ["Asteroid belt","A few space rocks","An asteroid belt","A thick asteroid belt",1],
  stars: ["Constellation","Three linked stars","A constellation","Three constellations",1],
  spacewhale: ["Space whales","A space whale","Two space whales","A space whale family",1],
  rocket: ["Rockets","A little rocket","Two rockets","A rocket fleet",1],
  visitors: ["Visitors","A curious visitor","Two visitors","A friendly fleet",1],
};
