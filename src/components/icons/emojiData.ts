/**
 * Kuratierte Emoji-Auswahl für Ordner- und Deck-Symbole.
 * Format je Zeile: "<Emoji> <Suchbegriffe (de/en)>"
 */
const RAW: Array<[category: string, lines: string]> = [
  [
    'Lernen & Schule',
    `📚 bücher books lernen stapel
📖 buch book lesen read
📕 buch rot book
📗 buch grün book
📘 buch blau book
📙 buch orange book
📓 notizbuch notebook heft
📔 notizbuch notebook
📒 heft ledger
📝 notiz notes schreiben memo
✏️ bleistift pencil
🖊️ stift pen
🖋️ füller pen
🖍️ wachsmalstift crayon
📏 lineal ruler
📐 geodreieck dreieck ruler
📎 büroklammer clip
📌 pin pinnwand
🗂️ register karteikarten index
🗃️ karteikasten card box
📇 kartei rolodex cards
🎓 abschluss uni studium graduation
🏫 schule school
🧑‍🎓 student studierende
🧑‍🏫 lehrer teacher
🧠 gehirn brain denken
💡 idee glühbirne idea
🔖 lesezeichen bookmark
🏷️ etikett tag label
✅ erledigt check done
❓ frage question
❗ wichtig ausrufezeichen important`,
  ],
  [
    'Naturwissenschaft & Mathe',
    `🔬 mikroskop biologie microscope
🔭 teleskop astronomie telescope
🧪 reagenzglas chemie test tube
⚗️ chemie destille alembic
🧬 dna genetik biologie
🧫 petrischale biologie
🦠 mikrobe bakterie virus
⚛️ atom physik
🧲 magnet physik
⚡ strom elektrizität energie
🌡️ thermometer temperatur
🧮 abakus rechnen mathe
➗ division mathe
✖️ multiplikation mal mathe
➕ plus addition mathe
➖ minus subtraktion mathe
🟰 gleich equals mathe
♾️ unendlich infinity
📈 graph steigend kurve statistik
📉 graph fallend statistik
📊 diagramm statistik chart
🔢 zahlen numbers
🪐 planet saturn astronomie
🌍 erde welt geografie globe
🗺️ karte geografie map
🌋 vulkan geologie
💎 diamant kristall
🦴 knochen anatomie
🫀 herz anatomie medizin
🫁 lunge anatomie medizin
🩺 stethoskop medizin arzt
💊 pille medikament pharmakologie
💉 spritze medizin
🩻 röntgen medizin`,
  ],
  [
    'Sprachen & Gesellschaft',
    `🗣️ sprechen sprache speak
💬 sprechblase chat
🌐 international welt sprachen
🔤 abc alphabet buchstaben
🇩🇪 deutsch deutschland german
🇬🇧 englisch england english uk
🇺🇸 englisch usa american
🇫🇷 französisch frankreich french
🇪🇸 spanisch spanien spanish
🇮🇹 italienisch italien italian
🇯🇵 japanisch japan japanese
🇨🇳 chinesisch china chinese
🇷🇺 russisch russland russian
🇹🇷 türkisch türkei turkish
⚖️ jura recht gesetz law
🏛️ geschichte politik institution history
📜 urkunde geschichte scroll
🗳️ wahl politik vote
💼 wirtschaft business arbeit
💰 geld finanzen money
🏦 bank finanzen
📰 zeitung nachrichten news
✍️ schreiben writing`,
  ],
  [
    'Kreativ & Technik',
    `🎨 kunst malen art palette
🎭 theater drama
🎵 musik note music
🎹 klavier piano musik
🎸 gitarre guitar musik
🎻 geige violine musik
🎤 mikrofon singen
📷 kamera foto photo
🎬 film movie
💻 laptop computer informatik
🖥️ computer desktop
⌨️ tastatur keyboard
🖱️ maus mouse
💾 diskette speichern
🤖 roboter ki ai
⚙️ zahnrad technik einstellungen gear
🔧 werkzeug schraubenschlüssel tool
🔨 hammer werkzeug
🛠️ werkzeuge tools
🧩 puzzle logik
🎮 spiel gaming controller
🕹️ joystick spiel`,
  ],
  [
    'Natur & Tiere',
    `🌱 pflanze wachsen sprout
🌿 kraut pflanze herb
🍀 kleeblatt glück
🌳 baum tree
🌲 tanne baum
🌵 kaktus
🌸 blüte blume flower
🌻 sonnenblume
🍁 blatt herbst
🌊 welle meer ozean
☀️ sonne sun
🌙 mond moon
⭐ stern star
✨ funkeln sparkles
🔥 feuer fire flamme
❄️ schnee kälte
🐶 hund dog
🐱 katze cat
🦊 fuchs fox
🐻 bär bear
🐼 panda
🦉 eule owl weisheit
🐝 biene bee
🦋 schmetterling butterfly
🐢 schildkröte turtle
🐙 oktopus octopus
🐬 delfin dolphin`,
  ],
  [
    'Alltag & Ziele',
    `🎯 ziel target fokus
🏆 pokal trophäe erfolg
🥇 gold medaille erster
🚀 rakete start rocket
⏰ wecker zeit alarm
⏳ sanduhr zeit
📅 kalender calendar
🗓️ planer kalender
🏠 haus zuhause home
🏋️ fitness sport training
🏃 laufen sport running
🧘 meditation yoga
🍎 apfel gesundheit apple
☕ kaffee coffee
🍕 pizza essen
🍳 kochen cooking
✈️ reisen flugzeug travel
🚗 auto car
❤️ herz liebe heart
💪 stark kraft muskel
😀 lachen smile happy
😎 cool sonnenbrille
🤓 nerd brille streber
🤔 nachdenken thinking
🥳 party feiern
🙌 hurra hände
👀 augen schauen
🔑 schlüssel key
🔒 schloss lock privat
📦 paket box archiv
🧭 kompass orientierung
🌈 regenbogen
💯 hundert perfekt`,
  ],
];

export interface EmojiEntry {
  emoji: string;
  keywords: string;
  category: string;
}

export const EMOJIS: EmojiEntry[] = RAW.flatMap(([category, lines]) =>
  lines
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const i = line.indexOf(' ');
      return { emoji: line.slice(0, i), keywords: line.slice(i + 1).toLowerCase(), category };
    }),
);

export const EMOJI_CATEGORIES = RAW.map(([c]) => c);
