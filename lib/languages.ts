import type { Language, Level, Lesson } from "./types";

// ─── Languages ───────────────────────────────────────────────────────────────

export const languages: Language[] = [
  {
    id: "es",
    name: "Spanish",
    nativeName: "Español",
    icon: "🇪🇸",
    description: "Conversational Spanish for everyday situations",
  },
  {
    id: "ja",
    name: "Japanese",
    nativeName: "日本語",
    icon: "🇯🇵",
    description: "Everyday Japanese greetings, restaurant visits and travel",
  },
  { id: "en", name: "English", nativeName: "English", icon: "🇬🇧", description: "Everyday English for conversations and travel" },
  { id: "fr", name: "French", nativeName: "Français", icon: "🇫🇷", description: "Meet people and order at a French café" },
  { id: "de", name: "German", nativeName: "Deutsch", icon: "🇩🇪", description: "Introductions, cafés and getting around in German" },
  { id: "it", name: "Italian", nativeName: "Italiano", icon: "🇮🇹", description: "Practical Italian for meeting people and exploring" },
  { id: "pt", name: "Portuguese", nativeName: "Português", icon: "🇧🇷", description: "Everyday conversations in Brazilian Portuguese" },
];

export function defaultExplanationLanguage(targetId: string): string {
  return targetId === "en" ? "es" : "en";
}

export function getLanguage(id: string): Language | undefined {
  return languages.find((l) => l.id === id);
}

// ─── Levels ──────────────────────────────────────────────────────────────────

export const levels: Level[] = [
  { id: "beginner", name: "Beginner", available: true },
  { id: "intermediate", name: "Intermediate", available: false },
  { id: "advanced", name: "Advanced", available: false },
];

// ─── Lessons ─────────────────────────────────────────────────────────────────

// Three reusable activities, each with its own target-language teaching material.
const everydayTopics = [
  { title: "Greetings & Introductions", promptFile: "introductions.md" },
  { title: "At a Café", promptFile: "cafe.md" },
  { title: "Getting Around", promptFile: "directions.md" },
];

const everydayPhrases: Record<string, string[][]> = {
  en: [
    ["Hello. Good morning.", "My name is… What’s your name?", "Nice to meet you."],
    ["A coffee, please.", "How much is it?", "Can I have the bill, please?"],
    ["Where is the station?", "Turn left. Turn right.", "Go straight ahead."],
  ],
  fr: [
    ["Bonjour. Bonsoir.", "Je m’appelle… Comment vous appelez-vous ?", "Enchanté. Enchantée."],
    ["Un café, s’il vous plaît.", "Combien ça coûte ?", "L’addition, s’il vous plaît."],
    ["Où est la gare ?", "Tournez à gauche. Tournez à droite.", "Allez tout droit."],
  ],
  de: [
    ["Hallo. Guten Morgen.", "Ich heiße … Wie heißen Sie?", "Freut mich."],
    ["Einen Kaffee, bitte.", "Was kostet das?", "Die Rechnung, bitte."],
    ["Wo ist der Bahnhof?", "Gehen Sie nach links. Gehen Sie nach rechts.", "Gehen Sie geradeaus."],
  ],
  it: [
    ["Ciao. Buongiorno.", "Mi chiamo… Come ti chiami?", "Piacere."],
    ["Un caffè, per favore.", "Quanto costa?", "Il conto, per favore."],
    ["Dov’è la stazione?", "Gira a sinistra. Gira a destra.", "Vai sempre dritto."],
  ],
  pt: [
    ["Oi. Bom dia.", "Eu me chamo… Como você se chama?", "Prazer."],
    ["Um café, por favor.", "Quanto custa?", "A conta, por favor."],
    ["Onde fica a estação?", "Vire à esquerda. Vire à direita.", "Siga em frente."],
  ],
};

const lessonGreetings: Record<string, (languageName: string) => string> = {
  en: name => `Hi, I’m Tessa, your ${name} tutor. Ready to practice with me?`,
  es: name => `¡Hola! Soy Tessa. Hoy vamos a practicar ${name}. ¿Empezamos?`,
  ja: name => `こんにちは、テッサです。今日は${name}を一緒に練習しましょう。`,
  fr: name => `Bonjour, je m’appelle Tessa. Aujourd’hui, on va pratiquer une langue ensemble : ${name}. On commence ?`,
  de: name => `Hallo, ich bin Tessa. Heute üben wir zusammen ${name}. Los geht’s!`,
  it: name => `Ciao, sono Tessa. La lingua che pratichiamo oggi è: ${name}. Cominciamo?`,
  pt: name => `Olá, eu sou a Tessa. Hoje vamos praticar ${name}. Vamos começar?`,
};

export function getLessonGreeting(lesson: Lesson, explanationLanguage: string): string {
  if (explanationLanguage === "en") return lesson.greeting;
  const name = new Intl.DisplayNames([explanationLanguage], { type: "language" }).of(lesson.languageId)!;
  return lessonGreetings[explanationLanguage](name);
}

export const lessons: Lesson[] = [
  // Spanish Beginner
  {
    id: "es-beginner-1",
    languageId: "es",
    level: "beginner",
    number: 1,
    title: "Greetings & Introductions",
    description: "Hola, me llamo..., ¿cómo estás?, mucho gusto",
    durationMin: 15,
    objectives: [
      "Greetings: hola, buenos días, buenas tardes",
      "Introductions: me llamo..., ¿cómo te llamas?",
      "Polite phrases: mucho gusto, encantado/a",
      "Numbers 1-5: uno, dos, tres, cuatro, cinco",
    ],
    greeting: "Hi! I'm Tessa, your Spanish tutor. Welcome to your first lesson — today we'll learn greetings and how to introduce yourself!",
    promptFile: "es-beginner-1.md",
  },
  {
    id: "es-beginner-2",
    languageId: "es",
    level: "beginner",
    number: 2,
    title: "At a Café",
    description: "Ordering food and drinks, prices, numbers 6-10",
    durationMin: 15,
    objectives: [
      "Ordering: un café por favor, quiero...",
      "Polite requests: por favor, gracias, la cuenta",
      "Asking prices: ¿cuánto cuesta?",
      "Numbers 6-10: seis, siete, ocho, nueve, diez",
    ],
    greeting: "Hi! Welcome back! Today we're going to a Spanish café — you'll learn how to order food and drinks.",
    promptFile: "es-beginner-2.md",
  },
  {
    id: "es-beginner-3",
    languageId: "es",
    level: "beginner",
    number: 3,
    title: "Getting Around",
    description: "Directions, asking for help, transportation",
    durationMin: 15,
    objectives: [
      "Asking directions: ¿dónde está...?",
      "Directions: izquierda, derecha, todo recto",
      "Transportation: necesito un taxi, el hotel",
      "Asking for help: perdón, ¿puede ayudarme?",
    ],
    greeting: "Hi! Great to see you again! Today we'll learn how to find your way around — asking for directions in Spanish.",
    promptFile: "es-beginner-3.md",
  },

  // Japanese Beginner
  {
    id: "ja-beginner-1",
    languageId: "ja",
    level: "beginner",
    number: 1,
    title: "Greetings & Introductions",
    description: "Ohayou, konnichiwa, watashi wa ... desu",
    durationMin: 15,
    objectives: [
      "Greetings: ohayou, konnichiwa, konbanwa",
      "Introductions: watashi wa ... desu",
      "Meeting someone: hajimemashite, yoroshiku onegaishimasu",
      "Basic responses: hai, iie, arigatou",
    ],
    greeting: "Hi! I'm Tessa, your Japanese tutor. Today we'll learn basic greetings and how to introduce yourself in Japanese!",
    promptFile: "ja-beginner-1.md",
  },
  {
    id: "ja-beginner-2",
    languageId: "ja",
    level: "beginner",
    number: 2,
    title: "At a Restaurant",
    description: "Sumimasen, ordering, prices, numbers 1-10",
    durationMin: 15,
    objectives: [
      "Getting attention: sumimasen",
      "Pointing and asking: kore wa nan desu ka?",
      "Asking price: ikura desu ka?",
      "Numbers 1-10: ichi through juu",
    ],
    greeting: "Hi! Welcome back! Today we're visiting a Japanese restaurant — you'll learn how to order and ask about the menu.",
    promptFile: "ja-beginner-2.md",
  },
  {
    id: "ja-beginner-3",
    languageId: "ja",
    level: "beginner",
    number: 3,
    title: "Everyday Phrases",
    description: "Daijoubu, wakarimasen, directions, time",
    durationMin: 15,
    objectives: [
      "Understanding: wakarimasen, mou ichido onegaishimasu",
      "Reassurance: daijoubu, daijoubu desu",
      "Location: doko, koko, soko, asoko",
      "Basic time: ima nanji desu ka?",
    ],
    greeting: "Hi! So glad you're back! Today we'll learn everyday phrases you'll need in Japan — things like saying you don't understand and asking for directions.",
    promptFile: "ja-beginner-3.md",
  },
  ...Object.entries(everydayPhrases).flatMap(([languageId, topics]) =>
    topics.map((objectives, index): Lesson => ({
      ...everydayTopics[index],
      id: `${languageId}-beginner-${index + 1}`,
      languageId,
      level: "beginner",
      number: index + 1,
      durationMin: 15,
      description: objectives.join(" "),
      objectives,
      greeting: lessonGreetings.en(getLanguage(languageId)!.name),
    })),
  ),
];

export function getLesson(id: string): Lesson | undefined {
  return lessons.find((l) => l.id === id);
}

export function getLessonsForLanguage(languageId: string, level: string = "beginner"): Lesson[] {
  return lessons.filter((l) => l.languageId === languageId && l.level === level);
}
