export type Tag = { id: string; icon: string; label: string; color: Color; match?: RegExp }
export type Color = 'rose' | 'peach' | 'butter' | 'mint' | 'sky' | 'lilac'
export const colors: Color[] = ['rose', 'peach', 'butter', 'mint', 'sky', 'lilac']
export const figures = ['🐷', '🐒', '🐶', '🐱', '🦊', '🐰', '🐸', '🐨', '🦆', '🐢', '🦉', '🦔', '🐻', '🦁', '🐙', '🐌']

// Reihenfolge = Vorrang beim Vorschlagen. Das letzte Thema ist der Auffangtopf.
export const goodTags: Tag[] = [
  { id: 'tiere', icon: '🐾', label: 'Tiere', color: 'peach',
    match: /hund|katze|kater\b|schwein|affe|pferd|vogel|vögel|gassi|\btier|welpe|kätzchen|hase|\bkuh|ziege|huhn|hühner|igel/ },
  { id: 'geschafft', icon: '🏁', label: 'Geschafft', color: 'mint',
    match: /gelernt|geschafft|produktiv|fertig|erledigt|bestanden|abgegeben|aufgeräumt|geputzt|gearbeitet|prüfung|klausur|hingekriegt|getraut/ },
  { id: 'lachen', icon: '😂', label: 'Gelacht', color: 'butter', match: /gelacht|lachen|lustig|witz|kaputtgelacht|lachflash/ },
  { id: 'menschen', icon: '👯', label: 'Menschen', color: 'rose',
    match: /freund|mama|papa|mutter|vater|schwester|bruder|\boma|\bopa|familie|telefoniert|getroffen|besuch|umarm|kompliment|baby|zusammen|mädels|\bdate\b|geschrieben hat/ },
  { id: 'bewegung', icon: '🤸', label: 'Bewegung', color: 'mint',
    match: /sport|gym|joggen|laufen war|training|yoga|getanzt|tanzen|geschwommen|schwimmen|fahrrad|geklettert|gesprungen|sprung|wandern/ },
  { id: 'draussen', icon: '🌤️', label: 'Draußen', color: 'sky',
    match: /geschneit|schnee|sonne|spazier|draußen|himmel|regen|wald|\bsee\b|meer|strand|berg|garten|sterne|wetter|luft/ },
  { id: 'essen', icon: '🍝', label: 'Essen', color: 'peach',
    match: /gegessen|essen|kaffee|\btee\b|kuchen|pizza|pasta|gekocht|gebacken|frühstück|käse|schoko|\beis\b|lecker|matcha|brunch|kekse|plätzchen/ },
  { id: 'kultur', icon: '🎧', label: 'Musik und Serien', color: 'lilac',
    match: /musik|\blied|song|konzert|serie|film|kino|buch|gelesen|podcast|klavier|gespielt|theater|museum/ },
  { id: 'ruhe', icon: '🛁', label: 'Ruhe', color: 'sky',
    match: /geschlafen|ausgeschlafen|schlaf|\bbad|sofa|couch|entspannt|nichts gemacht|pause|ruhe|\bbett|gechillt/ },
  { id: 'einfachso', icon: '🍀', label: 'Einfach so', color: 'butter' },
]
export const growTags: Tag[] = [
  { id: 'zeit', icon: '⏰', label: 'Pünktlichkeit', color: 'peach', match: /pünktlich|zu spät|verspät|timing|bahn verpasst|früher los/ },
  { id: 'schlaf', icon: '😴', label: 'Schlaf', color: 'sky', match: /schlaf|ins bett|wach geblieben|müde/ },
  { id: 'handy', icon: '📱', label: 'Handy', color: 'lilac', match: /handy|tiktok|instagram|insta\b|gescrollt|scroll|bildschirm/ },
  { id: 'aufschieben', icon: '🐌', label: 'Aufschieben', color: 'butter', match: /aufgeschoben|aufschieb|prokrast|angefangen|anfangen|verschoben/ },
  { id: 'lernen', icon: '📚', label: 'Lernen und Arbeit', color: 'mint', match: /lern|produktiv|arbeit|\buni\b|konzentr/ },
  { id: 'reden', icon: '💬', label: 'Miteinander', color: 'rose', match: /gesagt|zugehört|gestritten|streit|geantwortet|zurückgeschrieben|gemeldet|geduld|genervt/ },
  { id: 'achten', icon: '🧣', label: 'Auf mich achten', color: 'sky', match: /pause|getrunken|raus ?gegangen|stress|zu viel vorgenommen|nein sagen/ },
  { id: 'sonstiges', icon: '🔧', label: 'Sonstiges', color: 'lilac' },
]
export type Kind = 'good' | 'grow'
export const tagsFor = (kind: Kind) => (kind === 'good' ? goodTags : growTags)
export function guessTag(kind: Kind, text: string) {
  const list = tagsFor(kind)
  const t = text.toLowerCase()
  return (list.find((x) => x.match?.test(t)) ?? list[list.length - 1]).id
}
export function tagOf(kind: Kind, id: string) {
  const list = tagsFor(kind)
  return list.find((t) => t.id === id) ?? list[list.length - 1]
}

const examples = [
  ['Der erste Schluck Kaffee', 'Jemand hat mich zum Lachen gebracht', 'Ich hab endlich den Abwasch gemacht'],
  ['Es hat geschneit', 'Neun Stunden gelernt, wer bin ich', 'Gassi mit dem Hund'],
  ['Etwas, das gut gerochen hat', 'Eine Nachricht, die dich gefreut hat', 'Etwas, das du geschafft hast'],
  ['Die Bahn kam einfach', 'Ein Schwein hat sehr laut gegrunzt', 'Das Bett war frisch bezogen'],
  ['Ein Moment, den du gern nochmal hättest', 'Jemand, der nett zu dir war', 'Etwas, das leichter ging als gedacht'],
  ['Ein Lied, das gepasst hat', 'Etwas Schönes auf dem Weg', 'Etwas richtig Leckeres'],
  ['Der Moment, als du heimkamst', 'Du warst nett zu jemandem', 'Etwas, das du sonst übersiehst'],
]
export const examplesFor = (day: string) =>
  examples[Math.floor(Date.parse(day) / 864e5) % examples.length]
