import type { VideoRecord, SubtitleCue } from '../types';

export interface SampleVideoDef {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string;
  duration: number;
  sourceLang: string;
  description: string;
  cues: Array<{
    start: number;
    end: number;
    text: string;
    translations: Record<string, string>;
  }>;
}

export const SAMPLE_VIDEOS: SampleVideoDef[] = [
  {
    videoId: 'UF8uR6Z6KLc',
    title: 'Steve Jobs’ 2005 Stanford Commencement Address',
    channel: 'Stanford',
    thumbnail: 'https://i.ytimg.com/vi/UF8uR6Z6KLc/hqdefault.jpg',
    duration: 904,
    sourceLang: 'en',
    description: 'Classic inspirational speech with clear, slow-paced English ideal for shadowing.',
    cues: [
      {
        start: 10,
        end: 16.5,
        text: 'I am honored to be with you today at your commencement from one of the finest universities in the world.',
        translations: {
          tr: 'Bugün dünyanın en seçkin üniversitelerinden birinden mezuniyetinizde sizinle olmaktan onur duyuyorum.',
          es: 'Me siento honrado de estar hoy con ustedes en su graduación de una de las mejores universidades del mundo.',
          de: 'Es ist mir eine Ehre, heute bei Ihrer Abschlussfeier an einer der besten Universitäten der Welt bei Ihnen zu sein.',
          fr: 'Je suis honoré d’être parmi vous aujourd’hui pour votre remise de diplômes dans l’une des meilleures universités du monde.',
        },
      },
      {
        start: 17,
        end: 23.5,
        text: 'I never graduated from college. Truth be told, this is the closest I’ve ever gotten to a college graduation.',
        translations: {
          tr: 'Ben üniversiteden hiç mezun olmadım. Doğrusunu söylemek gerekirse, bir üniversite mezuniyetine en çok yaklaştığım an bu.',
          es: 'Nunca me gradué de la universidad. A decir verdad, esto es lo más cerca que he estado de una graduación universitaria.',
          de: 'Ich habe nie einen College-Abschluss gemacht. Ehrlich gesagt ist dies das Nächste, was ich je an einen Abschluss herangekommen bin.',
          fr: 'Je n’ai jamais obtenu de diplôme universitaire. À vrai dire, c’est ce qui s’en rapproche le plus dans toute ma vie.',
        },
      },
      {
        start: 24,
        end: 30.5,
        text: 'Today I want to tell you three stories from my life. That’s it. No big deal. Just three stories.',
        translations: {
          tr: 'Bugün size hayatımdan üç hikâye anlatmak istiyorum. Hepsi bu. Büyük bir şey değil. Sadece üç hikâye.',
          es: 'Hoy quiero contarles tres historias de mi vida. Eso es todo. Nada del otro mundo. Solo tres historias.',
          de: 'Heute möchte ich Ihnen drei Geschichten aus meinem Leben erzählen. Das ist alles. Keine große Sache. Nur drei Geschichten.',
          fr: 'Aujourd’hui, je veux vous raconter trois histoires de ma vie. C’est tout. Rien de bien grand. Juste trois histoires.',
        },
      },
      {
        start: 31,
        end: 36,
        text: 'The first story is about connecting the dots.',
        translations: {
          tr: 'İlk hikâye noktaları birleştirmekle ilgili.',
          es: 'La primera historia trata sobre conectar los puntos.',
          de: 'Die erste Geschichte handelt davon, die Punkte zu verbinden.',
          fr: 'La première histoire consiste à relier les points.',
        },
      },
      {
        start: 36.5,
        end: 44,
        text: 'You can’t connect the dots looking forward; you can only connect them looking backward.',
        translations: {
          tr: 'İleriye bakarak noktaları birleştiremezsiniz; onları yalnızca geriye bakarak birleştirebilirsiniz.',
          es: 'No puedes conectar los puntos mirando hacia adelante; solo puedes conectarlos mirando hacia atrás.',
          de: 'Man kann die Punkte nicht verbinden, wenn man nach vorne schaut; man kann sie nur rückwärts verbinden.',
          fr: 'Vous ne pouvez pas relier les points en regardant vers l’avant ; vous ne pouvez les relier qu’en regardant vers l’arrière.',
        },
      },
      {
        start: 44.5,
        end: 52,
        text: 'So you have to trust that the dots will somehow connect in your future.',
        translations: {
          tr: 'Bu yüzden noktaların gelecekte bir şekilde birbirine bağlanacağına güvenmek zorundasınız.',
          es: 'Así que tienes que confiar en que los puntos se conectarán de alguna manera en tu futuro.',
          de: 'Also muss man darauf vertrauen, dass sich die Punkte in der Zukunft irgendwie verbinden werden.',
          fr: 'Vous devez donc avoir confiance dans le fait que les points finiront par se relier dans votre avenir.',
        },
      },
      {
        start: 52.5,
        end: 60,
        text: 'You have to trust in something — your gut, destiny, life, karma, whatever.',
        translations: {
          tr: 'Bir şeye güvenmek zorundasınız: içgüdülerinize, kadere, hayata, karmaya, her neyse.',
          es: 'Tienes que confiar en algo: tu instinto, el destino, la vida, el karma, lo que sea.',
          de: 'Man muss an etwas glauben — an sein Bauchgefühl, das Schicksal, das Leben, Karma, was auch immer.',
          fr: 'Il faut croire en quelque chose : son instinct, le destin, la vie, le karma, peu importe.',
        },
      },
      {
        start: 60.5,
        end: 68,
        text: 'This approach has never let me down, and it has made all the difference in my life.',
        translations: {
          tr: 'Bu yaklaşım beni hiçbir zaman yarı yolda bırakmadı ve hayatımdaki bütün farkı yarattı.',
          es: 'Este enfoque nunca me ha fallado y ha marcado toda la diferencia en mi vida.',
          de: 'Dieser Ansatz hat mich nie im Stich gelassen und hat in meinem Leben den entscheidenden Unterschied gemacht.',
          fr: 'Cette approche ne m’a jamais déçu et a fait toute la différence dans ma vie.',
        },
      },
      {
        start: 68.5,
        end: 76,
        text: 'My second story is about love and loss. I was lucky — I found what I loved to do early in life.',
        translations: {
          tr: 'İkinci hikâyem sevgi ve kayıpla ilgili. Şanslıydım; yapmayı sevdiğim şeyi hayatımın erken döneminde buldum.',
          es: 'Mi segunda historia trata sobre el amor y la pérdida. Tuve suerte: encontré lo que amaba hacer temprano en la vida.',
          de: 'Meine zweite Geschichte handelt von Liebe und Verlust. Ich hatte Glück — ich fand früh im Leben, was ich liebte.',
          fr: 'Ma deuxième histoire parle d’amour et de perte. J’ai eu de la chance : j’ai trouvé tôt ce que j’aimais faire.',
        },
      },
      {
        start: 76.5,
        end: 84,
        text: 'Your work is going to fill a large part of your life, and the only way to be truly satisfied is to do great work.',
        translations: {
          tr: 'İşiniz hayatınızın büyük bir bölümünü dolduracak ve gerçekten tatmin olmanın tek yolu harika işler yapmaktır.',
          es: 'Tu trabajo va a llenar una gran parte de tu vida, y la única manera de estar verdaderamente satisfecho es hacer un gran trabajo.',
          de: 'Eure Arbeit wird einen großen Teil eures Lebens ausfüllen, und wirklich zufrieden ist man nur mit großartiger Arbeit.',
          fr: 'Votre travail occupera une grande partie de votre vie, et la seule façon d’être vraiment satisfait est de faire un excellent travail.',
        },
      },
      {
        start: 84.5,
        end: 92,
        text: 'And the only way to do great work is to love what you do. If you haven’t found it yet, keep looking.',
        translations: {
          tr: 'Harika işler yapmanın tek yolu ise yaptığınız işi sevmektir. Henüz bulamadıysanız aramaya devam edin.',
          es: 'Y la única manera de hacer un gran trabajo es amar lo que haces. Si aún no lo has encontrado, sigue buscando.',
          de: 'Und großartige Arbeit leistet man nur, wenn man liebt, was man tut. Wenn ihr es noch nicht gefunden habt, sucht weiter.',
          fr: 'Et la seule façon de faire un excellent travail est d’aimer ce que vous faites. Si vous ne l’avez pas encore trouvé, continuez à chercher.',
        },
      },
      {
        start: 92.5,
        end: 100,
        text: 'Don’t settle. As with all matters of the heart, you’ll know when you find it.',
        translations: {
          tr: 'Yetinmeyin. Kalple ilgili tüm konularda olduğu gibi, onu bulduğunuzda anlayacaksınız.',
          es: 'No te conformes. Como en todos los asuntos del corazón, lo sabrás cuando lo encuentres.',
          de: 'Gebt euch nicht zufrieden. Wie bei allen Herzensangelegenheiten werdet ihr es wissen, wenn ihr es gefunden habt.',
          fr: 'Ne vous contentez pas de moins. Comme pour toutes les affaires de cœur, vous le saurez quand vous le trouverez.',
        },
      },
      {
        start: 100.5,
        end: 108,
        text: 'Stay hungry. Stay foolish. Thank you all very much.',
        translations: {
          tr: 'Aç kalın. Budala kalın. Hepinize çok teşekkür ederim.',
          es: 'Sigan hambrientos. Sigan siendo insensatos. Muchas gracias a todos.',
          de: 'Bleibt hungrig. Bleibt töricht. Vielen Dank euch allen.',
          fr: 'Restez affamés. Restez fous. Merci beaucoup à tous.',
        },
      },
    ],
  },
  {
    videoId: 'aircAruvnKk',
    title: 'But what is a neural network? | Deep Learning Ch. 1',
    channel: '3Blue1Brown',
    thumbnail: 'https://i.ytimg.com/vi/aircAruvnKk/hqdefault.jpg',
    duration: 1153,
    sourceLang: 'en',
    description: 'Visual explanation of neural networks with crisp, articulate technical vocabulary.',
    cues: [
      {
        start: 0,
        end: 6,
        text: 'This is a 3. It’s sloppily written and rendered at an extremely low resolution of 28 by 28 pixels.',
        translations: {
          tr: 'Bu bir 3. Özensiz yazılmış ve 28x28 piksel gibi son derece düşük bir çözünürlükte işlenmiş.',
          es: 'Esto es un 3. Está escrito descuidadamente y renderizado a una resolución extremadamente baja de 28 por 28 píxeles.',
          de: 'Das ist eine 3. Sie ist schlampig geschrieben und in extrem niedriger Auflösung von 28 mal 28 Pixeln dargestellt.',
          fr: 'Ceci est un 3. Il est écrit négligemment et rendu à une très basse résolution de 28 par 28 pixels.',
        },
      },
      {
        start: 6.5,
        end: 13,
        text: 'But your brain has no trouble recognizing it as a 3.',
        translations: {
          tr: 'Ancak beyniniz bunu 3 olarak tanımakta hiçbir zorluk çekmez.',
          es: 'Pero tu cerebro no tiene ningún problema en reconocerlo como un 3.',
          de: 'Aber Ihr Gehirn hat keine Mühe, sie als 3 zu erkennen.',
          fr: 'Mais votre cerveau n’a aucun mal à le reconnaître comme un 3.',
        },
      },
      {
        start: 13.5,
        end: 21,
        text: 'And I want you to take a moment to appreciate how crazy it is that brains can do this so effortlessly.',
        translations: {
          tr: 'Ve beyinlerin bunu bu kadar zahmetsizce yapabilmesinin ne kadar çılgınca olduğunu bir anlığına takdir etmenizi istiyorum.',
          es: 'Y quiero que te tomes un momento para apreciar lo loco que es que el cerebro pueda hacer esto sin esfuerzo.',
          de: 'Nehmen Sie sich einen Moment Zeit zu schätzen, wie erstaunlich es ist, dass Gehirne dies so mühelos können.',
          fr: 'Prenez un moment pour apprécier à quel point il est fou que les cerveaux puissent faire cela sans effort.',
        },
      },
      {
        start: 21.5,
        end: 29,
        text: 'If you try to write a program that takes in a grid of pixels and outputs a single digit from 0 to 9...',
        translations: {
          tr: 'Piksel ızgarası alıp 0 ile 9 arasında tek bir rakam çıktısı veren bir program yazmaya çalışırsanız...',
          es: 'Si intentas escribir un programa que tome una cuadrícula de píxeles y devuelva un dígito del 0 al 9...',
          de: 'Wenn Sie ein Programm schreiben, das ein Pixelraster nimmt und eine einzelne Ziffer von 0 bis 9 ausgibt...',
          fr: 'Si vous essayez d’écrire un programme qui prend une grille de pixels et renvoie un chiffre de 0 à 9...',
        },
      },
      {
        start: 29.5,
        end: 37,
        text: 'What was once easy becomes laughably difficult to describe with traditional rules.',
        translations: {
          tr: 'Bir zamanlar kolay olan şey, geleneksel kurallarla tanımlaması gülünç derecede zor bir hâle gelir.',
          es: 'Lo que antes era fácil se vuelve ridículamente difícil de describir con reglas tradicionales.',
          de: 'Was einst einfach war, wird mit traditionellen Regeln lächerlich schwer zu beschreiben.',
          fr: 'Ce qui était facile devient ridiculement difficile à décrire avec des règles traditionnelles.',
        },
      },
      {
        start: 37.5,
        end: 45,
        text: 'That is where machine learning and neural networks enter the picture.',
        translations: {
          tr: 'İşte makine öğrenmesi ve yapay sinir ağları tam burada devreye girer.',
          es: 'Ahí es donde entran en escena el aprendizaje automático y las redes neuronales.',
          de: 'Genau hier kommen maschinelles Lernen und neuronale Netze ins Spiel.',
          fr: 'C’est là que l’apprentissage automatique et les réseaux de neurones entrent en jeu.',
        },
      },
      {
        start: 45.5,
        end: 53,
        text: 'Each neuron holds a number between zero and one, called its activation.',
        translations: {
          tr: 'Her nöron, aktivasyon adı verilen sıfır ile bir arasında bir sayı tutar.',
          es: 'Cada neurona guarda un número entre cero y uno, llamado su activación.',
          de: 'Jedes Neuron hält eine Zahl zwischen null und eins, die Aktivierung genannt wird.',
          fr: 'Chaque neurone contient un nombre entre zéro et un, appelé son activation.',
        },
      },
      {
        start: 53.5,
        end: 61,
        text: 'By connecting layers together, simple patterns combine to form complex concepts.',
        translations: {
          tr: 'Katmanları birbirine bağlayarak, basit örüntüler karmaşık kavramlar oluşturmak üzere birleşir.',
          es: 'Al conectar capas entre sí, los patrones simples se combinan para formar conceptos complejos.',
          de: 'Durch das Verbinden von Schichten kombinieren sich einfache Muster zu komplexen Konzepten.',
          fr: 'En reliant les couches entre elles, des motifs simples se combinent pour former des concepts complexes.',
        },
      },
      {
        start: 61.5,
        end: 70,
        text: 'The network learns by adjusting thousands of tiny weights to reduce its mistakes over time.',
        translations: {
          tr: 'Ağ, zaman içinde hatalarını azaltmak için binlerce küçük ağırlığı ayarlayarak öğrenir.',
          es: 'La red aprende ajustando miles de pequeños pesos para reducir sus errores con el tiempo.',
          de: 'Das Netzwerk lernt, indem es Tausende kleiner Gewichte anpasst, um seine Fehler zu reduzieren.',
          fr: 'Le réseau apprend en ajustant des milliers de petits poids pour réduire ses erreurs au fil du temps.',
        },
      },
    ],
  },
  {
    videoId: '8jPQjjsBbIc',
    title: 'How to stay calm when you know you’ll be stressed',
    channel: 'TED',
    thumbnail: 'https://i.ytimg.com/vi/8jPQjjsBbIc/hqdefault.jpg',
    duration: 740,
    sourceLang: 'en',
    description: 'Neuroscientist Daniel Levitin shares practical everyday English about stress and focus.',
    cues: [
      {
        start: 0,
        end: 7,
        text: 'A few years ago, I broke into my own house. I had just driven home and realized I forgot my keys.',
        translations: {
          tr: 'Birkaç yıl önce kendi evime gizlice girdim. Eve yeni gelmiştim ve anahtarlarımı unuttuğumu fark ettim.',
          es: 'Hace unos años entré a la fuerza en mi propia casa. Acababa de llegar y me di cuenta de que olvidé mis llaves.',
          de: 'Vor einigen Jahren brach ich in mein eigenes Haus ein. Ich war gerade heimgefahren und merkte, dass ich meine Schlüssel vergessen hatte.',
          fr: 'Il y a quelques années, je suis entré par effraction chez moi. Je venais de rentrer et j’avais oublié mes clés.',
        },
      },
      {
        start: 7.5,
        end: 15,
        text: 'It was freezing cold, dark outside, and my phone was inside the house.',
        translations: {
          tr: 'Hava buz gibiydi, dışarısı karanlıktı ve telefonum evin içindeydi.',
          es: 'Hacía muchísimo frío, estaba oscuro afuera y mi teléfono estaba dentro de la casa.',
          de: 'Es war eiskalt, draußen dunkel und mein Handy lag im Haus.',
          fr: 'Il faisait un froid glacial, nuit dehors, et mon téléphone était à l’intérieur.',
        },
      },
      {
        start: 15.5,
        end: 23,
        text: 'When you are under stress, your brain releases cortisol, which makes it hard to think clearly.',
        translations: {
          tr: 'Stres altındayken beyniniz kortizol salgılar ve bu da net düşünmenizi zorlaştırır.',
          es: 'Cuando estás bajo estrés, tu cerebro libera cortisol, lo que dificulta pensar con claridad.',
          de: 'Unter Stress schüttet das Gehirn Cortisol aus, was klares Denken erschwert.',
          fr: 'Lorsque vous êtes stressé, votre cerveau libère du cortisol, ce qui rend difficile de penser clairement.',
        },
      },
      {
        start: 23.5,
        end: 31,
        text: 'That is why planning ahead while you are calm is one of the smartest habits you can build.',
        translations: {
          tr: 'İşte bu yüzden sakinken önceden plan yapmak edinebileceğiniz en akıllı alışkanlıklardan biridir.',
          es: 'Por eso planificar con anticipación mientras estás tranquilo es uno de los hábitos más inteligentes.',
          de: 'Deshalb ist vorausschauendes Planen in ruhigen Momenten eine der klügsten Gewohnheiten.',
          fr: 'C’est pourquoi planifier à l’avance quand on est calme est l’une des habitudes les plus intelligentes.',
        },
      },
      {
        start: 31.5,
        end: 39,
        text: 'We call this simple practice a pre-mortem: imagining what might go wrong before it happens.',
        translations: {
          tr: 'Bu basit uygulamaya ön-otopsi diyoruz: gerçekleşmeden önce nelerin ters gidebileceğini hayal etmek.',
          es: 'Llamamos a esta práctica un pre-mortem: imaginar qué podría salir mal antes de que suceda.',
          de: 'Wir nennen diese Methode ein Pre-Mortem: sich vorstellen, was schiefgehen könnte, bevor es passiert.',
          fr: 'Nous appelons cela un pré-mortem : imaginer ce qui pourrait mal tourner avant que cela n’arrive.',
        },
      },
      {
        start: 39.5,
        end: 47,
        text: 'Even putting your keys in the exact same bowl every single day frees up mental energy.',
        translations: {
          tr: 'Anahtarlarınızı her gün aynı kâseye koymak bile zihinsel enerjinizi boşa çıkarır.',
          es: 'Incluso dejar tus llaves en el mismo cuenco cada día libera energía mental.',
          de: 'Schon das tägliche Ablegen der Schlüssel in derselben Schale spart mentale Energie.',
          fr: 'Même poser vos clés dans le même bol chaque jour libère de l’énergie mentale.',
        },
      },
      {
        start: 47.5,
        end: 55,
        text: 'Small systems turn chaotic moments into calm, automatic decisions.',
        translations: {
          tr: 'Küçük sistemler kaotik anları sakin ve otomatik kararlara dönüştürür.',
          es: 'Los pequeños sistemas convierten momentos caóticos en decisiones tranquilas y automáticas.',
          de: 'Kleine Systeme verwandeln chaotische Momente in ruhige, automatische Entscheidungen.',
          fr: 'De petits systèmes transforment des moments chaotiques en décisions calmes et automatiques.',
        },
      },
    ],
  },
];

export function buildSampleVideoRecord(sample: SampleVideoDef, targetLang: string): VideoRecord {
  const cues: SubtitleCue[] = sample.cues.map((c, idx) => ({
    id: idx,
    start: c.start,
    end: c.end,
    text: c.text,
    translation: c.translations[targetLang] ?? undefined,
  }));

  return {
    videoId: sample.videoId,
    title: sample.title,
    channel: sample.channel,
    thumbnail: sample.thumbnail,
    duration: sample.duration,
    sourceLang: sample.sourceLang,
    targetLang,
    cues,
    lastTime: 0,
    lastWatchedAt: Date.now(),
    saved: false,
    transcriptSource: 'sample',
  };
}
