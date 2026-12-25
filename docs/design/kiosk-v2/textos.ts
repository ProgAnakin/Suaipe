// Textos novos do quiosque v2. Acrescentar ao tipo T e aos 5 idiomas em src/i18n/translations.ts (IT manda).
// "—" no comentário = chave atual que esta substitui. Sem emoji, sem caixa alta, sem "!". PT/ES/FR: pedir leitura de um nativo da loja.
type V2 = {
  attractTitle: string; attractSub: string; attractCode: string;           // — splash.headline/sub/step1-4, attract.*
  whoTitle: string; whoSub: string; start: string; emailUse: string;       // — welcome.tagline/subtitle/cta/privacy/noSpam
  hint: string;                                                            // — quiz.chooseDestiny, tutorial.*
  loading: string;                                                         // — quiz.loadingCards/loadingCardsSub
  forYou: (n: string) => string; withCode: string; because: string; noneMatched: string; // — result.gadgetIntro/scanning/match/perfectMatch
  sendsTo: (items: string /* itens reais unidos por ", " */) => string; wrongEmail: string; send: string; sendNoDiscount: string; // — result.sendTo/emailSubtitle/cta/video/manual/discount
  itemCode: string; itemVideo: string; itemFaq: string; itemProduct: string;
  done: (n: string) => string; onWay: string; saved: (n: string) => string; stepAsk: string; stepCode: string; inEmail: string; finish: string; // — success.title/productOnWay/benefits/restart
  resetsIn: string; keepGoing: string;                                     // — inactivity.countdown/dismiss
  offline: string;                                                         // — welcome.offlineBanner
};
export const v2: Record<"it" | "en" | "pt" | "es" | "fr", V2> = {
  it: { attractTitle: "Quale gadget fa per te?", attractSub: "8 domande, sì o no. Due minuti.", attractCode: "Alla fine, un codice sconto via email",
    whoTitle: "A chi mandiamo il codice?", whoSub: "Prima i tuoi dati, poi 8 domande veloci.", start: "Inizia le domande", emailUse: "Usiamo l'email per mandarti risultato e codice sconto.",
    hint: "Tocca una risposta o fai scorrere la carta", loading: "Un momento, prepariamo le domande",
    forYou: (n) => n ? `${n}, questo è per te.` : "Questo è per te.", withCode: "con il codice, per 24 ore", because: "Perché hai detto sì a", noneMatched: "Nessun sì in comune: ecco un prodotto da scoprire in negozio.",
    sendsTo: (i) => `Nella tua email: ${i}. Arriva a`, wrongEmail: "Email sbagliata? Chiedi a un consulente.", send: "Mandami il codice sconto", sendNoDiscount: "Mandami la scheda",
    itemCode: "Codice sconto", itemVideo: "Video", itemFaq: "FAQ", itemProduct: "Scheda prodotto",
    done: (n) => n ? `Fatto, ${n}.` : "Fatto.", onWay: "La tua email è in arrivo a", saved: (n) => n ? `Salvato, ${n}.` : "Salvato.", stepAsk: "Chiedi a un consulente di mostrartelo.", stepCode: "Apri l'email e mostra il codice in cassa entro 24 ore.", inEmail: "Nella tua email", finish: "Fine, ricomincia",
    resetsIn: "Il quiz si azzera tra", keepGoing: "Continua", offline: "Connessione assente. Continua pure: l'email parte appena torna." },
  en: { attractTitle: "Which gadget is right for you?", attractSub: "8 questions, yes or no. Two minutes.", attractCode: "At the end, a discount code by email",
    whoTitle: "Where should we send the code?", whoSub: "Your details first, then 8 quick questions.", start: "Start the questions", emailUse: "We use your email to send your result and discount code.",
    hint: "Tap an answer or swipe the card", loading: "One moment, getting the questions ready",
    forYou: (n) => n ? `${n}, this one is for you.` : "This one is for you.", withCode: "with the code, for 24 hours", because: "Because you said yes to", noneMatched: "No yes in common: here is something to discover in store.",
    sendsTo: (i) => `In your email: ${i}. Sent to`, wrongEmail: "Wrong email? Ask a consultant.", send: "Send me the discount code", sendNoDiscount: "Send me the details",
    itemCode: "Discount code", itemVideo: "Video", itemFaq: "FAQ", itemProduct: "Product details",
    done: (n) => n ? `Done, ${n}.` : "Done.", onWay: "Your email is on its way to", saved: (n) => n ? `Saved, ${n}.` : "Saved.", stepAsk: "Ask a consultant to show it to you.", stepCode: "Open the email and show the code at the till within 24 hours.", inEmail: "In your email", finish: "Finish and restart",
    resetsIn: "The quiz resets in", keepGoing: "Continue", offline: "No connection. Carry on: your email leaves as soon as it is back." },
  pt: { attractTitle: "Qual gadget combina com você?", attractSub: "8 perguntas, sim ou não. Dois minutos.", attractCode: "No fim, um código de desconto por email",
    whoTitle: "Para quem enviamos o código?", whoSub: "Primeiro os seus dados, depois 8 perguntas rápidas.", start: "Começar as perguntas", emailUse: "Usamos o email para enviar o resultado e o código de desconto.",
    hint: "Toque numa resposta ou deslize o cartão", loading: "Um momento, preparando as perguntas",
    forYou: (n) => n ? `${n}, este é para você.` : "Este é para você.", withCode: "com o código, por 24 horas", because: "Porque você disse sim a", noneMatched: "Nenhum sim em comum: aqui está um produto para descobrir na loja.",
    sendsTo: (i) => `No seu email: ${i}. Vai para`, wrongEmail: "Email errado? Fale com um consultor.", send: "Quero o código de desconto", sendNoDiscount: "Quero os detalhes",
    itemCode: "Código de desconto", itemVideo: "Vídeo", itemFaq: "FAQ", itemProduct: "Ficha do produto",
    done: (n) => n ? `Pronto, ${n}.` : "Pronto.", onWay: "O seu email está a caminho de", saved: (n) => n ? `Guardado, ${n}.` : "Guardado.", stepAsk: "Peça a um consultor para mostrar o produto.", stepCode: "Abra o email e mostre o código no caixa em até 24 horas.", inEmail: "No seu email", finish: "Terminar e recomeçar",
    resetsIn: "O quiz recomeça em", keepGoing: "Continuar", offline: "Sem conexão. Pode continuar: o email sai assim que ela voltar." },
  es: { attractTitle: "¿Qué gadget va contigo?", attractSub: "8 preguntas, sí o no. Dos minutos.", attractCode: "Al final, un código de descuento por email",
    whoTitle: "¿A quién enviamos el código?", whoSub: "Primero tus datos, después 8 preguntas rápidas.", start: "Empezar las preguntas", emailUse: "Usamos el email para enviarte el resultado y el código.",
    hint: "Toca una respuesta o desliza la carta", loading: "Un momento, preparamos las preguntas",
    forYou: (n) => n ? `${n}, este es para ti.` : "Este es para ti.", withCode: "con el código, durante 24 horas", because: "Porque dijiste sí a", noneMatched: "Ningún sí en común: aquí tienes un producto para descubrir en tienda.",
    sendsTo: (i) => `En tu email: ${i}. Llega a`, wrongEmail: "¿Email incorrecto? Pregunta a un asesor.", send: "Envíame el código", sendNoDiscount: "Envíame la ficha",
    itemCode: "Código de descuento", itemVideo: "Vídeo", itemFaq: "FAQ", itemProduct: "Ficha del producto",
    done: (n) => n ? `Listo, ${n}.` : "Listo.", onWay: "Tu email va en camino a", saved: (n) => n ? `Guardado, ${n}.` : "Guardado.", stepAsk: "Pide a un asesor que te lo enseñe.", stepCode: "Abre el email y muestra el código en caja antes de 24 horas.", inEmail: "En tu email", finish: "Terminar y reiniciar",
    resetsIn: "El quiz se reinicia en", keepGoing: "Continuar", offline: "Sin conexión. Sigue: el email saldrá en cuanto vuelva." },
  fr: { attractTitle: "Quel gadget est fait pour vous ?", attractSub: "8 questions, oui ou non. Deux minutes.", attractCode: "À la fin, un code de réduction par email",
    whoTitle: "À qui envoyer le code ?", whoSub: "D'abord vos coordonnées, puis 8 questions rapides.", start: "Commencer les questions", emailUse: "Votre email sert à envoyer le résultat et le code.",
    hint: "Touchez une réponse ou faites glisser la carte", loading: "Un instant, nous préparons les questions",
    forYou: (n) => n ? `${n}, voici pour vous.` : "Voici pour vous.", withCode: "avec le code, pendant 24 h", because: "Car vous avez dit oui à", noneMatched: "Aucun oui en commun : voici un produit à découvrir en boutique.",
    sendsTo: (i) => `Dans votre email : ${i}. Envoyé à`, wrongEmail: "Email incorrect ? Demandez à un conseiller.", send: "Envoyez-moi le code de réduction", sendNoDiscount: "Envoyez-moi la fiche",
    itemCode: "Code de réduction", itemVideo: "Vidéo", itemFaq: "FAQ", itemProduct: "Fiche produit",
    done: (n) => n ? `C'est fait, ${n}.` : "C'est fait.", onWay: "Votre email est en route vers", saved: (n) => n ? `Enregistré, ${n}.` : "Enregistré.", stepAsk: "Demandez à un conseiller de vous le montrer.", stepCode: "Ouvrez l'email et montrez le code en caisse sous 24 heures.", inEmail: "Dans votre email", finish: "Terminer, recommencer",
    resetsIn: "Le quiz sera réinitialisé dans", keepGoing: "Continuer", offline: "Pas de connexion. Continuez : l'email partira dès son retour." },
};
