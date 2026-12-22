// Contenido del prototipo, escrito a mano.
// En la app real, la IA generará lecciones con esta misma forma:
// una lista de pasos, cada uno con un tipo (predict, info, choice, plane, sliders...).

export const TOPIC = {
  title: "Inteligencia artificial",
  pitch: "Desde cómo una IA entiende una palabra hasta cómo escribe ChatGPT por dentro.",
  lessons: [
    { id: 1, title: "Palabras con coordenadas", subtitle: "Cómo una IA convierte significado en números", minutes: 12 },
    { id: 2, title: "Cómo aprende una máquina", subtitle: "Aprender con ejemplos" },
    { id: 3, title: "Predecir números o categorías", subtitle: "Dos tipos de pregunta" },
    { id: 4, title: "Neuronas artificiales", subtitle: "La pieza básica" },
    { id: 5, title: "Aprender de los errores", subtitle: "Ajustar poco a poco" },
    { id: 6, title: "Memorizar o entender", subtitle: "El problema del examen repetido" },
    { id: 7, title: "¿Qué tan bueno es?", subtitle: "Medir sin engañarse" },
    { id: 8, title: "Atención", subtitle: "El truco detrás de ChatGPT" },
    { id: 9, title: "Cómo escribe ChatGPT", subtitle: "Una palabra a la vez" },
    { id: 10, title: "Hablarle bien a una IA", subtitle: "Instrucciones y herramientas" },
  ],
};

// Fuentes verificadas: cada una respalda lo que dicen los pasos que la citan.
const ML_COURSE = "https://developers.google.com/machine-learning";
export const SOURCES = {
  spotifyRecs: { title: "Contextual and Sequential User Embeddings for Music Recommendation", by: "Spotify Research", year: 2021, url: "https://research.atspotify.com/2021/4/contextual-and-sequential-user-embeddings-for-music-recommendation" },
  spotifySearch: { title: "Introducing Natural Language Search for Podcast Episodes", by: "Spotify Engineering", year: 2022, url: "https://engineering.atspotify.com/2022/03/introducing-natural-language-search-for-podcast-episodes" },
  word2vec: { title: "Efficient Estimation of Word Representations in Vector Space", by: "Mikolov y otros, Google", year: 2013, url: "https://arxiv.org/abs/1301.3781" },
  analogies: { title: "Fair Is Better than Sensational: Man Is to Doctor as Woman Is to Doctor", by: "Nissim, van Noord y van der Goot, Computational Linguistics", year: 2020, url: "https://aclanthology.org/2020.cl-2.7/" },
  slp: { title: "Speech and Language Processing, capítulo «Embeddings»", by: "Jurafsky y Martin, Stanford", year: "3.ª ed.", url: "https://web.stanford.edu/~jurafsky/slp3/" },
  distributional: { title: "Distributional semantics", by: "Wikipedia", url: "https://en.wikipedia.org/wiki/Distributional_semantics" },
  similarity: { title: "Measuring similarity from embeddings", by: "Google, curso de Machine Learning", url: `${ML_COURSE}/clustering/dnn-clustering/supervised-similarity` },
  openaiEmbeddings: { title: "New embedding models and API updates", by: "OpenAI", year: 2024, url: "https://openai.com/index/new-embedding-models-and-api-updates/" },
  superposition: { title: "Toy Models of Superposition", by: "Anthropic", year: 2022, url: "https://transformer-circuits.pub/2022/toy_model/index.html" },
  transformer: { title: "Attention Is All You Need", by: "Vaswani y otros, Google", year: 2017, url: "https://arxiv.org/abs/1706.03762" },
  tokens: { title: "What are tokens and how to count them?", by: "OpenAI", url: "https://help.openai.com/en/articles/4936856-what-are-tokens-and-how-to-count-them" },
  supervised: { title: "Supervised Learning", by: "Google, curso de Machine Learning", url: `${ML_COURSE}/intro-to-ml/supervised` },
  gradient: { title: "Linear regression: Gradient descent", by: "Google, curso de Machine Learning", url: `${ML_COURSE}/crash-course/linear-regression/gradient-descent` },
  overfitting: { title: "Overfitting", by: "Google, curso de Machine Learning", url: `${ML_COURSE}/crash-course/overfitting/overfitting` },
  llm: { title: "LLMs: What's a large language model?", by: "Google, curso de Machine Learning", url: `${ML_COURSE}/crash-course/llm/transformers` },
};

export const DIAGNOSTIC = [
  {
    lesson: 2,
    sources: ["supervised"],
    prompt: "Quieres una app que distinga fotos de perros y de gatos. ¿Qué necesita sobre todo?",
    options: [
      { text: "Miles de fotos ya marcadas como «perro» o «gato»", correct: true },
      { text: "Reglas escritas a mano, como «si tiene bigotes, es gato»" },
      { text: "Una cámara de mejor calidad" },
    ],
  },
  {
    lesson: 5,
    sources: ["supervised", "gradient"],
    prompt: "Mientras aprende, una IA calcula que una casa vale 100 millones, pero vale 80. ¿Qué hace para mejorar?",
    options: [
      { text: "Ajusta un poco sus números internos para equivocarse menos", correct: true },
      { text: "Borra todo lo aprendido y empieza de cero" },
      { text: "Nada: solo una persona puede corregirla" },
    ],
  },
  {
    lesson: 6,
    sources: ["overfitting"],
    prompt: "Una IA acierta el 99 % con las fotos con las que practicó, pero solo el 60 % con fotos nuevas. ¿Qué pasó?",
    options: [
      { text: "Le faltó practicar más con las mismas fotos" },
      { text: "Memorizó esas fotos en vez de aprender a reconocer", correct: true },
      { text: "Las fotos nuevas estaban dañadas" },
    ],
  },
  {
    lesson: 9,
    sources: ["llm"],
    prompt: "Cuando ChatGPT escribe su respuesta, ¿cómo elige cada palabra?",
    options: [
      { text: "Copia frases completas de una página web" },
      { text: "Calcula cuál es la palabra más probable que sigue", correct: true },
      { text: "Elige entre respuestas que alguien escribió antes" },
    ],
  },
];

export const LESSON = {
  id: 1,
  title: "Palabras con coordenadas",
  steps: [
    {
      type: "predict",
      eyebrow: "Piensa primero",
      prompt: "Spotify te recomienda una canción que nunca has escuchado. Y te encanta. ¿Cómo lo supo?",
      options: [
        { text: "Alguien de Spotify la eligió para mí", reply: "Con millones de usuarios, no alcanzarían las personas." },
        { text: "La comparó con las que ya escucho", reply: "Vas bien encaminado." },
        { text: "Fue suerte", reply: "Si fuera suerte, fallaría casi siempre." },
      ],
      reveal:
        "Spotify describe cada canción con una lista de números, aprendida de lo que la gente escucha junta. Si dos canciones tienen números parecidos, suelen gustarle a la misma gente. Hoy vas a ver cómo funciona eso por dentro.",
      sources: ["spotifyRecs"],
    },
    {
      type: "info",
      eyebrow: "El problema",
      text: "Una computadora no entiende la palabra **gato**. Solo entiende números.",
      display: { type: "flow", items: ["gato", "?"] },
      after: "¿Cómo se convierte un significado en números?",
    },
    {
      type: "choice",
      eyebrow: "Primera idea",
      prompt: "Numeramos las palabras en orden. ¿Qué falla?",
      display: { type: "chips", items: ["gato = 1", "perro = 2", "queso = 3"] },
      options: [
        { text: "Nada, funciona bien", why: "Sirve para identificar palabras, pero no dice nada de lo que significan." },
        {
          text: "Los números no dicen qué palabras se parecen",
          correct: true,
          why: "El 2 no está «cerca» del 1 por ser perro. Es solo una etiqueta, como un número de cédula.",
        },
        { text: "Hacen falta números más grandes", why: "El tamaño da igual: cualquier número sigue siendo una etiqueta sin significado." },
      ],
      sources: ["word2vec"],
    },
    {
      type: "plane",
      eyebrow: "Mejor idea",
      prompt: "Un mapa de significados. Arrastra **gato** y **manzana** a donde creas que van.",
      fixed: [
        { label: "perro", x: 22, y: 30, group: "animal" },
        { label: "tigre", x: 34, y: 15, group: "animal" },
        { label: "pizza", x: 66, y: 74, group: "comida" },
        { label: "pan", x: 78, y: 60, group: "comida" },
      ],
      movers: [
        { label: "gato", x: 10, y: 92, group: "animal" },
        { label: "manzana", x: 90, y: 92, group: "comida" },
      ],
      groups: { animal: "animales", comida: "comida" },
      good: "Lo que se parece queda cerca. Esa es toda la idea.",
      sources: ["slp", "word2vec"],
    },
    {
      type: "info",
      eyebrow: "Ponle nombre",
      text: "Cada palabra quedó en un punto con coordenadas, como **gato = (2, 8)**. Esa lista de números se llama **embedding**.",
      display: { type: "definition", term: "Embedding", text: "La ubicación de algo en un mapa de significados." },
      sources: ["openaiEmbeddings", "slp"],
    },
    {
      type: "choice",
      eyebrow: "Úsalo",
      prompt: "Según sus coordenadas, ¿qué par se parece más?",
      display: { type: "chips", items: ["perro (2, 7)", "gato (2, 8)", "pizza (8, 2)"] },
      options: [
        { text: "perro y gato", correct: true, why: "Sus coordenadas casi coinciden: están a un paso. La pizza queda lejos de los dos." },
        { text: "gato y pizza", why: "(2, 8) y (8, 2) quedan en esquinas opuestas del mapa." },
        { text: "perro y pizza", why: "(2, 7) y (8, 2) están lejos. Busca el par cuyos números casi coinciden." },
      ],
      deeper:
        "Con embeddings se usa mucho la **similitud coseno**: imagina una flecha desde el centro hasta cada punto y mide si apuntan en la misma dirección. Va de −1 (opuestas) a 1 (misma dirección).",
      sources: ["similarity", "spotifySearch"],
    },
    {
      type: "info",
      eyebrow: "Dos números no alcanzan",
      text: "Un gato y un tigre se parecen, pero no tanto. Para captar esos matices se usan más coordenadas. Imagina que cada una mide un rasgo.",
    },
    {
      // El objetivo es describir al tigre. El parecido con el gato es la consecuencia que se observa.
      type: "sliders",
      eyebrow: "Constrúyelo",
      prompt: "Describe al **tigre** con las tres barras. Arriba verás cuánto se parece al gato.",
      reference: "gato",
      target: "tigre",
      dims: [
        { label: "¿Es un animal?", ref: 0.95, min: 0.7, low: "**¿Es un animal?** quedó bajo. ¿Un tigre no es un animal?" },
        { label: "¿Es grande?", ref: 0.15, min: 0.6, low: "**¿Es grande?** quedó bajo, como en el gato. ¿Un tigre es más grande o más pequeño que un gato?" },
        { label: "¿Vive en una casa?", ref: 0.9, max: 0.4, high: "**¿Vive en una casa?** quedó alto, como en el gato. ¿Has visto un tigre viviendo en una casa?" },
      ],
      good: "Comparten «animal», pero el tamaño y el lugar donde viven los separan. Por eso quedan cerca, pero no encima.",
    },
    {
      type: "analogy",
      eyebrow: "Lo sorprendente",
      prompt: "Con coordenadas puedes sumar y restar significados. Toca los pasos en orden.",
      axes: { x: "más realeza", y: "más femenino" },
      points: [
        { label: "hombre", x: 15, y: 20 },
        { label: "mujer", x: 15, y: 80 },
        { label: "rey", x: 80, y: 20 },
        { label: "reina", x: 80, y: 80, target: true },
      ],
      steps: [
        { button: "rey", to: { x: 80, y: 20 }, caption: "Empiezas en **rey**: mucha realeza, masculino." },
        { button: "− hombre", to: { x: 65, y: 0 }, label: "realeza sola", caption: "Quitas «hombre»: queda la realeza sola, sin género." },
        { button: "+ mujer", to: { x: 80, y: 80 }, caption: "Sumas «mujer» y caes justo en **reina**." },
      ],
      result: "reina",
      deeper:
        "Este ejemplo se hizo famoso con **word2vec**, de Google (2013). En la práctica el resultado no cae exacto en «reina»: se busca la palabra más cercana sin contar rey, hombre ni mujer. Si no se excluyen, a menudo la más cercana es una de las palabras de partida.",
      sources: ["word2vec", "analogies"],
    },
    {
      type: "choice",
      eyebrow: "Úsalo",
      prompt: "Si **París − Francia + Italia** da otra palabra, ¿cuál sería?",
      options: [
        { text: "Roma", correct: true, why: "Quitas «Francia», pones «Italia» y conservas «capital». Es un ejemplo del artículo original de word2vec." },
        { text: "Pizza", why: "La pizza tiene que ver con Italia, pero perdiste lo que aporta París: ser una capital." },
        { text: "Europa", why: "Europa es un continente. Lo que conservas de París es «ser capital»." },
      ],
      sources: ["word2vec"],
    },
    {
      type: "predict",
      eyebrow: "Piensa primero",
      prompt: "¿Quién decide las coordenadas de cada palabra?",
      options: [
        { text: "Personas, palabra por palabra", reply: "Son millones de palabras y matices. A mano sería imposible." },
        { text: "La IA, leyendo muchísimo texto", reply: "Así es." },
        { text: "Un diccionario", reply: "Un diccionario define, pero no dice qué tan cerca está una palabra de otra." },
      ],
      reveal: "La IA las aprende sola, leyendo. Veamos cómo.",
      sources: ["word2vec"],
    },
    {
      type: "choice",
      multi: true,
      eyebrow: "La pista está en las frases",
      prompt: "¿Qué palabras encajan aquí?",
      display: { type: "sentence", text: "Le di comida a mi ___ y se durmió en el sofá." },
      options: [{ text: "gato", correct: true }, { text: "perro", correct: true }, { text: "piedra" }, { text: "martes" }],
      good: "Gato y perro aparecen en frases parecidas, así que la IA los pone cerca. Piedra y martes casi nunca aparecen así.",
      bad: "Gato y perro encajan: los dos comen y duermen en un sofá. Como aparecen en frases parecidas, la IA los pone cerca.",
      deeper:
        "Es la **hipótesis distribucional**. El lingüista J. R. Firth la popularizó en los años 50: «conocerás una palabra por la compañía que frecuenta».",
      sources: ["distributional", "slp"],
    },
    {
      type: "order",
      eyebrow: "Cómo aprende",
      prompt: "Ordena los pasos con los que la IA arma el mapa.",
      items: [
        "Al empezar, pone cada palabra en un lugar al azar",
        "Lee una frase y tapa una palabra",
        "Intenta adivinar la palabra tapada",
        "Si falla, mueve un poco las palabras",
      ],
      good: "Al principio el mapa es puro desorden. Cada error mueve las palabras un poquito, y después de miles de millones de frases el mapa queda ordenado.",
      bad: "Primero todo está al azar. Luego tapa una palabra, intenta adivinarla y, si falla, corrige un poco. Eso se repite miles de millones de veces.",
      sources: ["word2vec", "gradient"],
    },
    {
      type: "info",
      eyebrow: "Fíjate en esto",
      text: "Nadie le dijo a la IA qué es un animal. El mapa se ordena solo, a fuerza de errores. Por eso sus coordenadas no tienen nombre: ninguna dice «es grande».",
      deeper:
        "Los modelos reales usan desde unos cientos hasta varios miles de coordenadas: word2vec usaba 300 y el modelo grande de embeddings de OpenAI llega a 3072. Las redes neuronales suelen mezclar varios rasgos en las mismas coordenadas, y por eso cuesta interpretarlas una por una.",
      sources: ["word2vec", "openaiEmbeddings", "superposition"],
    },
    {
      type: "fill",
      eyebrow: "Aplícalo",
      prompt: "Así funciona un buscador que entiende lo que quieres decir. Completa la línea que falta.",
      code: [
        'pregunta ← "¿cómo cuido a mi gato?"',
        "p ← EMBEDDING(pregunta)",
        "PARA CADA artículo EN biblioteca:",
        "    a ← EMBEDDING(artículo)",
        "    puntaje ← ____(p, a)",
        "MOSTRAR los 3 de más puntaje",
      ],
      options: ["PARECIDO", "CONTAR_LETRAS", "ORDEN_ALFABÉTICO"],
      answer: "PARECIDO",
      good: "Mide qué tan cerca están los dos puntos en el mapa. Por eso encuentra «Cuidados para felinos» aunque no diga «gato».",
      bad: "Lo que importa es qué tan cerca están la pregunta y el artículo en el mapa. Contar letras u ordenar por alfabeto no dice nada del significado.",
      deeper:
        "Spotify busca episodios de pódcast así desde 2022: convierte tu búsqueda y cada episodio en vectores y muestra los más cercanos, medidos con similitud coseno.",
      sources: ["spotifySearch"],
    },
    {
      type: "choice",
      multi: true,
      eyebrow: "En tu día a día",
      prompt: "¿Cuáles de estos usan embeddings?",
      options: [
        { text: "Las recomendaciones de Spotify", correct: true },
        { text: "ChatGPT leyendo tu pregunta", correct: true },
        { text: "Un buscador que entiende sinónimos", correct: true },
        { text: "Una calculadora sumando 2 + 2" },
      ],
      good: "Todos menos la calculadora, que trabaja con números exactos y no con significados. ChatGPT parte tu mensaje en pedazos y convierte cada uno en un embedding antes de procesarlo.",
      bad: "Todos usan embeddings menos la calculadora: ella trabaja con números exactos, no con significados.",
      deeper:
        "ChatGPT no trabaja con palabras completas sino con **tokens**: una palabra entera, un pedazo de palabra o un signo. «gatito», por ejemplo, podría partirse en «gat» + «ito», y cada token tiene su propio embedding.",
      sources: ["spotifyRecs", "transformer", "tokens", "spotifySearch"],
    },
    {
      type: "write",
      eyebrow: "Explícalo con tus palabras",
      prompt: "Cuéntaselo a un amigo en una o dos frases: ¿qué es un embedding y para qué sirve?",
      placeholder: "Un embedding es…",
      checklist: [
        "Dije que convierte un significado en números o coordenadas",
        "Dije que lo parecido queda cerca",
        "Di un ejemplo de para qué sirve",
      ],
      example:
        "Es la ubicación de una palabra en un mapa de significados, escrita como una lista de números. Las palabras parecidas quedan cerca, y eso sirve para recomendar canciones o buscar por significado.",
    },
    {
      type: "connect",
      eyebrow: "Crúzalo con algo que conoces",
      prompt: "Un embedding se parece a…",
      options: [
        {
          title: "Las coordenadas GPS",
          subtitle: "de un lugar en el mapa",
          quality: "good",
          reply: "Igual que en el GPS, dos puntos cercanos se parecen. La diferencia: el GPS usa 2 números con nombre (latitud y longitud), y un embedding usa cientos sin nombre.",
        },
        {
          title: "La ficha técnica de un carro",
          subtitle: "potencia, tamaño, consumo…",
          quality: "good",
          reply: "Cada dato de la ficha es un rasgo, como cada coordenada. La diferencia: en la ficha alguien eligió qué medir. En un embedding, la IA descubre los rasgos sola.",
        },
        {
          title: "Una receta de cocina",
          subtitle: "los pasos para preparar un plato",
          quality: "partial",
          reply: "Se parecen en que ambos describen algo con datos. Pero una receta es una secuencia de pasos, y un embedding es una ubicación. Lo más parecido de la receta sería la lista de ingredientes con sus cantidades.",
        },
      ],
    },
  ],
  summary: {
    ideas: [
      "Un embedding es una ubicación en un mapa de significados.",
      "Lo parecido queda cerca, y esa cercanía se puede medir.",
      "La IA arma el mapa sola, adivinando palabras en millones de frases.",
    ],
    next: "**Banco** para sentarse y **banco** de dinero: ¿deberían tener el mismo embedding? Guárdala. La resuelves en la lección 8, Atención.",
  },
};
