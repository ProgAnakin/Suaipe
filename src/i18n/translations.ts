export type Lang = "it" | "en" | "pt" | "es" | "fr";

export interface T {
  splash: {
    headline: string;
    sub: string;
    /** what the visitor gets at the end; hidden when no product of the store has a discount */
    code: string;
    tap: string;
    chooseLang: string;
  };
  welcome: {
    tagline: string;
    /** the same two lines in a store that gives no discount: no code is promised */
    taglineNoCode: string;
    firstName: string;
    lastName: string;
    emailPlaceholder: string;
    firstNameError: string;
    lastNameError: string;
    emailError: string;
    /** followed by a likelier spelling of the address; tapping it accepts */
    emailSuggestion: string;
    emailKeep: string;
    cooldownError: (hours: number) => string;
    cta: string;
    subtitle: string;
    noStore: string;
    /** shown instead of starting the quiz on a device nobody has assigned to a store yet */
    noStoreHint: string;
    catalogOffline: string;
    offlineBanner: string;
    emailUse: string;
    emailUseNoCode: string;
    consentLabel: string;
    consentRead: string;
    close: string;
    consentRequired: string;
  };
  quiz: {
    questionOf: (current: number, total: number) => string;
    hint: string;
    loading: string;
  };
  tutorial: {
    header: string;
    no: string;
    yes: string;
    ready: string;
  };
  swipe: {
    yes: string;
    no: string;
  };
  result: {
    forYou: (name: string) => string;
    /** follows the discount: "−10% …" */
    withCode: string;
    /** followed by the topics the visitor said yes to and the product is about */
    because: string;
    noneMatched: string;
    /** `items` is what the e-mail REALLY carries for this product (see lib/offer.ts); the address follows */
    sendsTo: (items: string) => string;
    items: { code: string; video: string; faq: string; product: string };
    wrongEmail: string;
    cta: string;
    ctaNoDiscount: string;
    productImageAlt: string;
  };
  changeEmail: {
    accessTitle: string;
    pinPrompt: string;
    pinError: string;
    tooManyAttempts: (seconds: number) => string;
    verifying: string;
    editTitle: string;
    currentEmail: string;
    newEmailPlaceholder: string;
    emailInvalid: string;
    save: string;
    cancel: string;
    connectionError: string;
  };
  categories: Record<string, string>;
  success: {
    title: (name: string) => string;
    productOnWay: string;
    /** the lead is saved but there is no connection: the e-mail follows */
    queuedTitle: (name: string) => string;
    queuedOnWay: string;
    queuedNote: string;
    stepAsk: string;
    stepCode: string;
    inEmail: string;
    spamNote: string;
    restart: string;
  };
  inactivity: {
    title: string;
    countdown: string;
    dismiss: string;
    restart: string;
  };
  // Staff-facing surfaces (admin overlay, kiosk lock screen, error boundary).
  // English-first because non-Italian stores need readable copy too.
  admin: {
    storeStep: {
      title: string;
      subtitle: string;
      saveAndReturn: string;
      goToAnalytics: string;
      goToConsulente: string;
      kioskActive: string;
      kioskInactive: string;
      kioskActiveDesc: string;
      kioskInactiveDesc: string;
      kioskInstallHint: string;
      /** leads saved on this iPad, waiting for a connection */
      pendingLeads: (n: number) => string;
      deactivate: string;
      activate: string;
    };
    pinStep: {
      confirm: string;
      unreachable: string;
      title: string;
      subtitle: string;
      cancel: string;
    };
    kioskLock: {
      pinTitle: string;
      pinSubtitle: string;
      lockTitle: string;
      lockSubtitle: string;
      startQuiz: string;
      deactivateKiosk: string;
      tooManyAttempts: (s: number) => string;
      verifying: string;
      cancel: string;
    };
    errorBoundary: {
      title: string;
      subtitle: string;
      reload: string;
    };
  };
  questions: Record<number, string>;
}

export const LANGUAGES: { code: Lang; flag: string; label: string; name: string }[] = [
  { code: "it", flag: "🇮🇹", label: "IT", name: "Italiano" },
  { code: "en", flag: "🇬🇧", label: "EN", name: "English" },
  { code: "pt", flag: "🇧🇷", label: "PT", name: "Português" },
  { code: "es", flag: "🇪🇸", label: "ES", name: "Español" },
  { code: "fr", flag: "🇫🇷", label: "FR", name: "Français" },
];

export const translations: Record<Lang, T> = {
  // ── ITALIANO ──────────────────────────────────────────────────────────────
  it: {
    splash: {
      headline: "Quale gadget fa per te?",
      sub: "8 domande, sì o no. Due minuti.",
      code: "Alla fine, un codice sconto via email",
      tap: "Tocca per iniziare",
      chooseLang: "Scegli la lingua",
    },
    welcome: {
      tagline: "A chi mandiamo il codice?",
      taglineNoCode: "A chi mandiamo il risultato?",
      firstName: "Nome",
      lastName: "Cognome",
      emailPlaceholder: "La tua email",
      firstNameError: "Inserisci il nome",
      lastNameError: "Inserisci il cognome",
      emailError: "Per favore, inserisci un'email valida.",
      emailSuggestion: "Forse intendevi",
      emailKeep: "È giusta così? Premi di nuovo il pulsante.",
      cooldownError: (h) => `Hai già partecipato di recente. Riprova tra ${h === 1 ? "un'ora" : `${h} ore`}.`,
      cta: "Inizia le domande",
      subtitle: "Prima i tuoi dati, poi 8 domande veloci.",
      noStore: "Sede non configurata",
      noStoreHint: "Chiedi a un collaboratore di selezionare la sede prima di iniziare.",
      catalogOffline: "Catalogo offline: verifica la connessione",
      offlineBanner: "Connessione assente. Continua pure: l'email parte appena torna.",
      emailUse: "Usiamo l'email per mandarti risultato e codice sconto.",
      emailUseNoCode: "Usiamo l'email per mandarti il risultato.",
      consentLabel: "Accetto l'informativa sulla privacy",
      consentRead: "Leggi",
      close: "Chiudi",
      consentRequired: "Devi accettare l'informativa per continuare",
    },
    quiz: {
      questionOf: (c, t) => `Domanda ${c} di ${t}`,
      hint: "Tocca una risposta o fai scorrere la carta",
      loading: "Un momento, prepariamo le domande",
    },
    tutorial: {
      header: "Come funziona?",
      no: "← Swipe per NO",
      yes: "Swipe per SÌ →",
      ready: "Sono pronto",
    },
    swipe: { yes: "SÌ", no: "NO" },
    result: {
      forYou: (n) => (n ? `${n}, questo è per te.` : "Questo è per te."),
      withCode: "con il codice, per 24 ore",
      because: "Perché hai detto sì a",
      noneMatched: "Nessun sì in comune: ecco un prodotto da scoprire in negozio.",
      sendsTo: (items) => `Nella tua email: ${items}. Arriva a`,
      items: { code: "codice sconto", video: "video", faq: "FAQ", product: "scheda prodotto" },
      wrongEmail: "Email sbagliata? Chiedi a un consulente.",
      cta: "Mandami il codice sconto",
      ctaNoDiscount: "Mandami la scheda",
      productImageAlt: "Immagine prodotto",
    },
    changeEmail: {
      accessTitle: "Accesso consulente",
      pinPrompt: "Inserisci il PIN per modificare l'email",
      pinError: "PIN non corretto",
      tooManyAttempts: (s) => `Troppi tentativi — riprova tra ${s}s`,
      verifying: "Verifica…",
      editTitle: "Modifica email",
      currentEmail: "Email attuale:",
      newEmailPlaceholder: "nuova@email.com",
      emailInvalid: "Email non valida",
      save: "Salva email",
      cancel: "Annulla",
      connectionError: "Errore di connessione — riprova tra qualche secondo.",
    },
    categories: {
      sport: "Sport", audio: "Audio", productivity: "Produttività",
      wellness: "Benessere", travel: "Viaggio", tech: "Tech",
      style: "Stile", recovery: "Recupero",
    },
    success: {
      title: (n) => (n ? `Fatto, ${n}.` : "Fatto."),
      productOnWay: "La tua email è in arrivo a",
      queuedTitle: (n) => (n ? `Salvato, ${n}.` : "Salvato."),
      queuedOnWay: "Appena torna la connessione, l'email parte per",
      queuedNote: "Nessuna connessione in questo momento: riceverai l'email appena torna.",
      stepAsk: "Chiedi a un consulente di mostrartelo.",
      stepCode: "Apri l'email e mostra il codice in cassa entro 24 ore.",
      inEmail: "Nella tua email",
      spamNote: "Non vedi l'email? Controlla anche la cartella spam.",
      restart: "Fine, ricomincia",
    },
    inactivity: {
      title: "Sei ancora lì?",
      countdown: "Il quiz si azzera tra",
      dismiss: "Continua",
      restart: "Ricomincia dall'inizio",
    },
    admin: {
      storeStep: {
        title: "Seleziona la Sede",
        subtitle: "Scegli la sede in cui si trova questo iPad",
        saveAndReturn: "✓ Salva sede e torna al quiz",
        goToAnalytics: "📊 Vai ad Analytics / Manager",
        goToConsulente: "🎓 Formazione Consulenti",
        kioskActive: "🔒 Modalità Kiosk Attiva",
        kioskInactive: "🔓 Modalità Kiosk",
        kioskActiveDesc: "Schermo a tutto schermo — barra indirizzi nascosta",
        kioskInactiveDesc: "Attiva per nascondere la barra del browser",
        kioskInstallHint: "⚠ Per digitare (email, nome) senza uscire dal kiosk: aggiungi l'app alla Home dell'iPad — Condividi → \"Aggiungi a Home\" — e aprila da quell'icona.",
        pendingLeads: (n) => `📥 ${n} contatti in attesa di connessione — partiranno da soli`,
        deactivate: "Disattiva",
        activate: "Attiva",
      },
      pinStep: {
        confirm: "Conferma il PIN",
        unreachable: "Impossibile verificare il PIN: manca la connessione",
        title: "Accesso Staff",
        subtitle: "Inserisci il PIN per accedere",
        cancel: "Annulla",
      },
      kioskLock: {
        pinTitle: "Disattiva Modalità Kiosk",
        pinSubtitle: "Inserisci il PIN staff per disattivare",
        lockTitle: "Schermo Bloccato",
        lockSubtitle: "Questo iPad è in modalità kiosk",
        startQuiz: "Avvia il Quiz",
        deactivateKiosk: "Disattiva Modalità Kiosk",
        tooManyAttempts: (s) => `Troppi tentativi. Riprova tra ${s}s`,
        verifying: "Verifica in corso…",
        cancel: "Annulla",
      },
      errorBoundary: {
        title: "Il sistema è momentaneamente offline",
        subtitle: "Stiamo lavorando per ripristinarlo. Tornerà operativo a breve — nessuna azione richiesta.",
        reload: "Ricarica",
      },
    },
    questions: {
      1: "Ti alleni regolarmente o pratichi sport?",
      2: "La musica è sempre con te, anche durante l'allenamento?",
      3: "Cerchi sempre modi per ottimizzare il tuo tempo?",
      4: "Dedichi ogni giorno del tempo alla cura di te stesso?",
      5: "Sei spesso in movimento o viaggi fuori casa?",
      6: "Ami i gadget smart che tracciano salute e attività?",
      7: "Il design e l'estetica degli oggetti contano tanto per te?",
      8: "Il recupero fisico e il sonno di qualità sono una priorità?",
    },
  },

  // ── ENGLISH ───────────────────────────────────────────────────────────────
  en: {
    splash: {
      headline: "Which gadget is right for you?",
      sub: "8 questions, yes or no. Two minutes.",
      code: "At the end, a discount code by email",
      tap: "Tap to start",
      chooseLang: "Choose language",
    },
    welcome: {
      tagline: "Where should we send the code?",
      taglineNoCode: "Where should we send the result?",
      firstName: "First name",
      lastName: "Last name",
      emailPlaceholder: "Your email",
      firstNameError: "Enter your first name",
      lastNameError: "Enter your last name",
      emailError: "Please enter a valid email address.",
      emailSuggestion: "Did you mean",
      emailKeep: "Correct as it is? Press the button again.",
      cooldownError: (h) => `You've already played recently. Try again in ${h === 1 ? "an hour" : `${h} hours`}.`,
      cta: "Start the questions",
      subtitle: "Your details first, then 8 quick questions.",
      noStore: "Store not configured",
      noStoreHint: "Please ask a team member to select the store before you start.",
      catalogOffline: "Catalog offline: check the connection",
      offlineBanner: "No connection. Carry on: your email leaves as soon as it is back.",
      emailUse: "We use your email to send your result and discount code.",
      emailUseNoCode: "We use your email to send your result.",
      consentLabel: "I accept the privacy notice",
      consentRead: "Read",
      close: "Close",
      consentRequired: "You must accept the privacy notice to continue",
    },
    quiz: {
      questionOf: (c, t) => `Question ${c} of ${t}`,
      hint: "Tap an answer or swipe the card",
      loading: "One moment, getting the questions ready",
    },
    tutorial: {
      header: "How does it work?",
      no: "← Swipe for NO",
      yes: "Swipe for YES →",
      ready: "I'm ready",
    },
    swipe: { yes: "YES", no: "NO" },
    result: {
      forYou: (n) => (n ? `${n}, this one is for you.` : "This one is for you."),
      withCode: "with the code, for 24 hours",
      because: "Because you said yes to",
      noneMatched: "No yes in common: here is something to discover in store.",
      sendsTo: (items) => `In your email: ${items}. Sent to`,
      items: { code: "discount code", video: "video", faq: "FAQ", product: "product details" },
      wrongEmail: "Wrong email? Ask a consultant.",
      cta: "Send me the discount code",
      ctaNoDiscount: "Send me the details",
      productImageAlt: "Product image",
    },
    changeEmail: {
      accessTitle: "Consultant access",
      pinPrompt: "Enter the PIN to change the email",
      pinError: "Incorrect PIN",
      tooManyAttempts: (s) => `Too many attempts — try again in ${s}s`,
      verifying: "Verifying…",
      editTitle: "Edit email",
      currentEmail: "Current email:",
      newEmailPlaceholder: "new@email.com",
      emailInvalid: "Invalid email",
      save: "Save email",
      cancel: "Cancel",
      connectionError: "Connection error — please try again in a moment.",
    },
    categories: {
      sport: "Sport", audio: "Audio", productivity: "Productivity",
      wellness: "Wellness", travel: "Travel", tech: "Tech",
      style: "Style", recovery: "Recovery",
    },
    success: {
      title: (n) => (n ? `Done, ${n}.` : "Done."),
      productOnWay: "Your email is on its way to",
      queuedTitle: (n) => (n ? `Saved, ${n}.` : "Saved."),
      queuedOnWay: "As soon as the connection is back, your email leaves for",
      queuedNote: "There is no connection right now: your email will arrive once it is back.",
      stepAsk: "Ask a consultant to show it to you.",
      stepCode: "Open the email and show the code at the till within 24 hours.",
      inEmail: "In your email",
      spamNote: "Can't find the email? Check your spam folder too.",
      restart: "Finish and restart",
    },
    inactivity: {
      title: "Still there?",
      countdown: "The quiz resets in",
      dismiss: "Continue",
      restart: "Restart from the beginning",
    },
    admin: {
      storeStep: {
        title: "Select Store",
        subtitle: "Choose the store where this iPad is located",
        saveAndReturn: "✓ Save store and return to quiz",
        goToAnalytics: "📊 Open Analytics / Manager",
        goToConsulente: "🎓 Consultant Training",
        kioskActive: "🔒 Kiosk Mode Active",
        kioskInactive: "🔓 Kiosk Mode",
        kioskActiveDesc: "Full-screen — browser address bar hidden",
        kioskInactiveDesc: "Activate to hide the browser bar",
        kioskInstallHint: "⚠ To type (email, name) without breaking kiosk mode: add the app to the iPad Home Screen — Share → \"Add to Home Screen\" — and open it from that icon.",
        pendingLeads: (n) => `📥 ${n} lead(s) waiting for a connection — they go out on their own`,
        deactivate: "Deactivate",
        activate: "Activate",
      },
      pinStep: {
        confirm: "Confirm PIN",
        unreachable: "The PIN cannot be checked: no connection",
        title: "Staff Access",
        subtitle: "Enter the PIN to continue",
        cancel: "Cancel",
      },
      kioskLock: {
        pinTitle: "Disable Kiosk Mode",
        pinSubtitle: "Enter the staff PIN to disable",
        lockTitle: "Screen Locked",
        lockSubtitle: "This iPad is in kiosk mode",
        startQuiz: "Start the Quiz",
        deactivateKiosk: "Disable Kiosk Mode",
        tooManyAttempts: (s) => `Too many attempts. Try again in ${s}s`,
        verifying: "Verifying…",
        cancel: "Cancel",
      },
      errorBoundary: {
        title: "The system is temporarily offline",
        subtitle: "We're restoring it. It will be back shortly — no action required.",
        reload: "Reload",
      },
    },
    questions: {
      1: "Do you exercise or play sports regularly?",
      2: "Is music always with you, even during workouts?",
      3: "Do you always look for ways to optimize your time?",
      4: "Do you dedicate time every day to taking care of yourself?",
      5: "Are you always on the move or traveling?",
      6: "Do you love smart gadgets that track health and activity?",
      7: "Do design and aesthetics matter a lot to you?",
      8: "Are physical recovery and quality sleep a priority?",
    },
  },

  // ── PORTUGUÊS ─────────────────────────────────────────────────────────────
  pt: {
    splash: {
      headline: "Qual gadget combina com você?",
      sub: "8 perguntas, sim ou não. Dois minutos.",
      code: "No fim, um código de desconto por email",
      tap: "Toque para começar",
      chooseLang: "Escolher idioma",
    },
    welcome: {
      tagline: "Para quem enviamos o código?",
      taglineNoCode: "Para quem enviamos o resultado?",
      firstName: "Nome",
      lastName: "Sobrenome",
      emailPlaceholder: "O seu email",
      firstNameError: "Insira o seu nome",
      lastNameError: "Insira o seu sobrenome",
      emailError: "Por favor, insira um email válido.",
      emailSuggestion: "Quis dizer",
      emailKeep: "Está certo assim? Toque no botão outra vez.",
      cooldownError: (h) => `Você já participou recentemente. Tente novamente em ${h === 1 ? "uma hora" : `${h} horas`}.`,
      cta: "Começar as perguntas",
      subtitle: "Primeiro os seus dados, depois 8 perguntas rápidas.",
      noStore: "Loja não configurada",
      noStoreHint: "Peça a um colaborador para selecionar a loja antes de começar.",
      catalogOffline: "Catálogo offline: verifique a conexão",
      offlineBanner: "Sem conexão. Pode continuar: o email sai assim que ela voltar.",
      emailUse: "Usamos o email para enviar o resultado e o código de desconto.",
      emailUseNoCode: "Usamos o email para enviar o resultado.",
      consentLabel: "Aceito a política de privacidade",
      consentRead: "Ler",
      close: "Fechar",
      consentRequired: "Você precisa aceitar a política de privacidade para continuar",
    },
    quiz: {
      questionOf: (c, t) => `Pergunta ${c} de ${t}`,
      hint: "Toque numa resposta ou deslize o cartão",
      loading: "Um momento, preparando as perguntas",
    },
    tutorial: {
      header: "Como funciona?",
      no: "← Swipe para NÃO",
      yes: "Swipe para SIM →",
      ready: "Estou pronto",
    },
    swipe: { yes: "SIM", no: "NÃO" },
    result: {
      forYou: (n) => (n ? `${n}, este é para você.` : "Este é para você."),
      withCode: "com o código, por 24 horas",
      because: "Porque você disse sim a",
      noneMatched: "Nenhum sim em comum: aqui está um produto para descobrir na loja.",
      sendsTo: (items) => `No seu email: ${items}. Vai para`,
      items: { code: "código de desconto", video: "vídeo", faq: "FAQ", product: "ficha do produto" },
      wrongEmail: "Email errado? Fale com um consultor.",
      cta: "Quero o código de desconto",
      ctaNoDiscount: "Quero os detalhes",
      productImageAlt: "Imagem do produto",
    },
    changeEmail: {
      accessTitle: "Acesso do consultor",
      pinPrompt: "Insira o PIN para alterar o email",
      pinError: "PIN incorreto",
      tooManyAttempts: (s) => `Muitas tentativas — tente novamente em ${s}s`,
      verifying: "Verificando…",
      editTitle: "Alterar email",
      currentEmail: "Email atual:",
      newEmailPlaceholder: "novo@email.com",
      emailInvalid: "Email inválido",
      save: "Salvar email",
      cancel: "Cancelar",
      connectionError: "Erro de conexão — tente novamente em instantes.",
    },
    categories: {
      sport: "Esporte", audio: "Áudio", productivity: "Produtividade",
      wellness: "Bem-estar", travel: "Viagem", tech: "Tech",
      style: "Estilo", recovery: "Recuperação",
    },
    success: {
      title: (n) => (n ? `Pronto, ${n}.` : "Pronto."),
      productOnWay: "O seu email está a caminho de",
      queuedTitle: (n) => (n ? `Salvo, ${n}.` : "Salvo."),
      queuedOnWay: "Assim que a conexão voltar, o email sai para",
      queuedNote: "Sem conexão neste momento: o email chega assim que ela voltar.",
      stepAsk: "Peça a um consultor para mostrar o produto.",
      stepCode: "Abra o email e mostre o código no caixa em até 24 horas.",
      inEmail: "No seu email",
      spamNote: "Não encontrou o email? Verifique também a pasta de spam.",
      restart: "Terminar e recomeçar",
    },
    inactivity: {
      title: "Ainda está aí?",
      countdown: "O quiz recomeça em",
      dismiss: "Continuar",
      restart: "Recomeçar do início",
    },
    admin: {
      storeStep: {
        title: "Selecionar Loja",
        subtitle: "Escolha a loja onde este iPad está",
        saveAndReturn: "✓ Salvar loja e voltar ao quiz",
        goToAnalytics: "📊 Ir para Analytics / Manager",
        goToConsulente: "🎓 Formação Consultores",
        kioskActive: "🔒 Modo Kiosk Ativo",
        kioskInactive: "🔓 Modo Kiosk",
        kioskActiveDesc: "Tela cheia — barra de endereço oculta",
        kioskInactiveDesc: "Ativar para ocultar a barra do navegador",
        kioskInstallHint: "⚠ Para digitar (email, nome) sem quebrar o modo kiosk: adicione o app à Tela de Início do iPad — Compartilhar → \"Adicionar à Tela de Início\" — e abra por esse ícone.",
        pendingLeads: (n) => `📥 ${n} contato(s) à espera de conexão — serão enviados sozinhos`,
        deactivate: "Desativar",
        activate: "Ativar",
      },
      pinStep: {
        confirm: "Confirmar o PIN",
        unreachable: "Não é possível verificar o PIN: sem conexão",
        title: "Acesso Staff",
        subtitle: "Insira o PIN para continuar",
        cancel: "Cancelar",
      },
      kioskLock: {
        pinTitle: "Desativar Modo Kiosk",
        pinSubtitle: "Insira o PIN do staff para desativar",
        lockTitle: "Tela Bloqueada",
        lockSubtitle: "Este iPad está em modo kiosk",
        startQuiz: "Iniciar o Quiz",
        deactivateKiosk: "Desativar Modo Kiosk",
        tooManyAttempts: (s) => `Muitas tentativas. Tente novamente em ${s}s`,
        verifying: "Verificando…",
        cancel: "Cancelar",
      },
      errorBoundary: {
        title: "O sistema está temporariamente offline",
        subtitle: "Estamos restaurando o sistema. Voltará em breve — nenhuma ação necessária.",
        reload: "Recarregar",
      },
    },
    questions: {
      1: "Você pratica esportes ou se exercita regularmente?",
      2: "A música está sempre com você, mesmo durante os treinos?",
      3: "Você sempre busca formas de otimizar seu tempo?",
      4: "Você dedica tempo todos os dias ao autocuidado?",
      5: "Você está sempre em movimento ou viajando?",
      6: "Você ama gadgets smart que monitoram saúde e atividade?",
      7: "Design e estética são importantes para você?",
      8: "Recuperação física e qualidade do sono são prioridades?",
    },
  },

  // ── ESPAÑOL ───────────────────────────────────────────────────────────────
  es: {
    splash: {
      headline: "¿Qué gadget va contigo?",
      sub: "8 preguntas, sí o no. Dos minutos.",
      code: "Al final, un código de descuento por email",
      tap: "Toca para empezar",
      chooseLang: "Elegir idioma",
    },
    welcome: {
      tagline: "¿A quién enviamos el código?",
      taglineNoCode: "¿A quién enviamos el resultado?",
      firstName: "Nombre",
      lastName: "Apellido",
      emailPlaceholder: "Tu email",
      firstNameError: "Introduce tu nombre",
      lastNameError: "Introduce tu apellido",
      emailError: "Por favor, introduce un email válido.",
      emailSuggestion: "Quizás querías decir",
      emailKeep: "¿Está bien así? Pulsa el botón otra vez.",
      cooldownError: (h) => `Ya has participado recientemente. Inténtalo de nuevo en ${h === 1 ? "una hora" : `${h} horas`}.`,
      cta: "Empezar las preguntas",
      subtitle: "Primero tus datos, después 8 preguntas rápidas.",
      noStore: "Tienda no configurada",
      noStoreHint: "Pide a un empleado que seleccione la tienda antes de empezar.",
      catalogOffline: "Catálogo sin conexión: comprueba la red",
      offlineBanner: "Sin conexión. Sigue: el email saldrá en cuanto vuelva.",
      emailUse: "Usamos el email para enviarte el resultado y el código.",
      emailUseNoCode: "Usamos el email para enviarte el resultado.",
      consentLabel: "Acepto la política de privacidad",
      consentRead: "Leer",
      close: "Cerrar",
      consentRequired: "Debes aceptar la política de privacidad para continuar",
    },
    quiz: {
      questionOf: (c, t) => `Pregunta ${c} de ${t}`,
      hint: "Toca una respuesta o desliza la carta",
      loading: "Un momento, preparamos las preguntas",
    },
    tutorial: {
      header: "¿Cómo funciona?",
      no: "← Swipe para NO",
      yes: "Swipe para SÍ →",
      ready: "Estoy listo",
    },
    swipe: { yes: "SÍ", no: "NO" },
    result: {
      forYou: (n) => (n ? `${n}, este es para ti.` : "Este es para ti."),
      withCode: "con el código, durante 24 horas",
      because: "Porque dijiste sí a",
      noneMatched: "Ningún sí en común: aquí tienes un producto para descubrir en tienda.",
      sendsTo: (items) => `En tu email: ${items}. Llega a`,
      items: { code: "código de descuento", video: "vídeo", faq: "FAQ", product: "ficha del producto" },
      wrongEmail: "¿Email incorrecto? Pregunta a un asesor.",
      cta: "Envíame el código",
      ctaNoDiscount: "Envíame la ficha",
      productImageAlt: "Imagen del producto",
    },
    changeEmail: {
      accessTitle: "Acceso del consultor",
      pinPrompt: "Introduce el PIN para cambiar el email",
      pinError: "PIN incorrecto",
      tooManyAttempts: (s) => `Demasiados intentos — inténtalo de nuevo en ${s}s`,
      verifying: "Verificando…",
      editTitle: "Editar email",
      currentEmail: "Email actual:",
      newEmailPlaceholder: "nuevo@email.com",
      emailInvalid: "Email no válido",
      save: "Guardar email",
      cancel: "Cancelar",
      connectionError: "Error de conexión — vuelve a intentarlo en un momento.",
    },
    categories: {
      sport: "Deporte", audio: "Audio", productivity: "Productividad",
      wellness: "Bienestar", travel: "Viaje", tech: "Tech",
      style: "Estilo", recovery: "Recuperación",
    },
    success: {
      title: (n) => (n ? `Listo, ${n}.` : "Listo."),
      productOnWay: "Tu email va en camino a",
      queuedTitle: (n) => (n ? `Guardado, ${n}.` : "Guardado."),
      queuedOnWay: "En cuanto vuelva la conexión, el email sale hacia",
      queuedNote: "Ahora mismo no hay conexión: recibirás el email en cuanto vuelva.",
      stepAsk: "Pide a un asesor que te lo enseñe.",
      stepCode: "Abre el email y muestra el código en caja antes de 24 horas.",
      inEmail: "En tu email",
      spamNote: "¿No ves el email? Revisa también la carpeta de spam.",
      restart: "Terminar y reiniciar",
    },
    inactivity: {
      title: "¿Sigues ahí?",
      countdown: "El quiz se reinicia en",
      dismiss: "Continuar",
      restart: "Volver a empezar desde el inicio",
    },
    admin: {
      storeStep: {
        title: "Seleccionar Tienda",
        subtitle: "Elige la tienda donde está este iPad",
        saveAndReturn: "✓ Guardar tienda y volver al quiz",
        goToAnalytics: "📊 Ir a Analytics / Manager",
        goToConsulente: "🎓 Formación Consultores",
        kioskActive: "🔒 Modo Kiosk Activo",
        kioskInactive: "🔓 Modo Kiosk",
        kioskActiveDesc: "Pantalla completa — barra de direcciones oculta",
        kioskInactiveDesc: "Activa para ocultar la barra del navegador",
        kioskInstallHint: "⚠ Para escribir (email, nombre) sin romper el modo kiosk: añade la app a la pantalla de inicio del iPad — Compartir → \"Añadir a inicio\" — y ábrela desde ese icono.",
        pendingLeads: (n) => `📥 ${n} contacto(s) esperando conexión — se enviarán solos`,
        deactivate: "Desactivar",
        activate: "Activar",
      },
      pinStep: {
        confirm: "Confirmar el PIN",
        unreachable: "No se puede comprobar el PIN: sin conexión",
        title: "Acceso Staff",
        subtitle: "Introduce el PIN para continuar",
        cancel: "Cancelar",
      },
      kioskLock: {
        pinTitle: "Desactivar Modo Kiosk",
        pinSubtitle: "Introduce el PIN del staff para desactivar",
        lockTitle: "Pantalla Bloqueada",
        lockSubtitle: "Este iPad está en modo kiosk",
        startQuiz: "Iniciar el Quiz",
        deactivateKiosk: "Desactivar Modo Kiosk",
        tooManyAttempts: (s) => `Demasiados intentos. Inténtalo de nuevo en ${s}s`,
        verifying: "Verificando…",
        cancel: "Cancelar",
      },
      errorBoundary: {
        title: "El sistema está temporalmente fuera de línea",
        subtitle: "Lo estamos restaurando. Volverá pronto — no se requiere ninguna acción.",
        reload: "Recargar",
      },
    },
    questions: {
      1: "¿Practicas deporte o haces ejercicio regularmente?",
      2: "¿La música siempre te acompaña, incluso en tus entrenamientos?",
      3: "¿Siempre buscas formas de optimizar tu tiempo?",
      4: "¿Dedicas tiempo cada día al cuidado personal?",
      5: "¿Siempre estás en movimiento o de viaje?",
      6: "¿Te gustan los gadgets smart que monitorizan salud y actividad?",
      7: "¿El diseño y la estética son importantes para ti?",
      8: "¿La recuperación física y el sueño de calidad son prioridades?",
    },
  },

  // ── FRANÇAIS ──────────────────────────────────────────────────────────────
  fr: {
    splash: {
      headline: "Quel gadget est fait pour vous ?",
      sub: "8 questions, oui ou non. Deux minutes.",
      code: "À la fin, un code de réduction par email",
      tap: "Touchez pour commencer",
      chooseLang: "Choisir la langue",
    },
    welcome: {
      tagline: "À qui envoyer le code ?",
      taglineNoCode: "À qui envoyer le résultat ?",
      firstName: "Prénom",
      lastName: "Nom",
      emailPlaceholder: "Votre email",
      firstNameError: "Entrez votre prénom",
      lastNameError: "Entrez votre nom",
      emailError: "Veuillez entrer une adresse email valide.",
      emailSuggestion: "Vouliez-vous dire",
      emailKeep: "Elle est correcte ? Appuyez à nouveau sur le bouton.",
      cooldownError: (h) => `Vous avez déjà participé récemment. Réessayez dans ${h === 1 ? "une heure" : `${h} heures`}.`,
      cta: "Commencer les questions",
      subtitle: "D'abord vos coordonnées, puis 8 questions rapides.",
      noStore: "Boutique non configurée",
      noStoreHint: "Demandez à un collaborateur de sélectionner la boutique avant de commencer.",
      catalogOffline: "Catalogue hors ligne : vérifiez la connexion",
      offlineBanner: "Pas de connexion. Continuez : l'email partira dès son retour.",
      emailUse: "Votre email sert à envoyer le résultat et le code.",
      emailUseNoCode: "Votre email sert à envoyer le résultat.",
      consentLabel: "J'accepte la politique de confidentialité",
      consentRead: "Lire",
      close: "Fermer",
      consentRequired: "Vous devez accepter la politique pour continuer",
    },
    quiz: {
      questionOf: (c, t) => `Question ${c} sur ${t}`,
      hint: "Touchez une réponse ou faites glisser la carte",
      loading: "Un instant, nous préparons les questions",
    },
    tutorial: {
      header: "Comment ça marche ?",
      no: "← Swipe pour NON",
      yes: "Swipe pour OUI →",
      ready: "Je suis prêt",
    },
    swipe: { yes: "OUI", no: "NON" },
    result: {
      forYou: (n) => (n ? `${n}, voici pour vous.` : "Voici pour vous."),
      withCode: "avec le code, pendant 24 h",
      because: "Car vous avez dit oui à",
      noneMatched: "Aucun oui en commun : voici un produit à découvrir en boutique.",
      sendsTo: (items) => `Dans votre email\u00a0: ${items}. Envoyé\u00a0à`,
      items: { code: "code de réduction", video: "vidéo", faq: "FAQ", product: "fiche produit" },
      wrongEmail: "Email incorrect ? Demandez à un conseiller.",
      cta: "Envoyez-moi le code",
      ctaNoDiscount: "Envoyez-moi la fiche",
      productImageAlt: "Image du produit",
    },
    changeEmail: {
      accessTitle: "Accès consultant",
      pinPrompt: "Entrez le PIN pour modifier l'email",
      pinError: "PIN incorrect",
      tooManyAttempts: (s) => `Trop de tentatives — réessayez dans ${s}s`,
      verifying: "Vérification…",
      editTitle: "Modifier l'email",
      currentEmail: "Email actuel :",
      newEmailPlaceholder: "nouveau@email.com",
      emailInvalid: "Email invalide",
      save: "Enregistrer l'email",
      cancel: "Annuler",
      connectionError: "Erreur de connexion — réessayez dans un instant.",
    },
    categories: {
      sport: "Sport", audio: "Audio", productivity: "Productivité",
      wellness: "Bien-être", travel: "Voyage", tech: "Tech",
      style: "Style", recovery: "Récupération",
    },
    success: {
      title: (n) => (n ? `C'est fait, ${n}.` : "C'est fait."),
      productOnWay: "Votre email est en route vers",
      queuedTitle: (n) => (n ? `Enregistré, ${n}.` : "Enregistré."),
      queuedOnWay: "Dès le retour de la connexion, l'email part vers",
      queuedNote: "Pas de connexion pour le moment : l'email arrivera dès son retour.",
      stepAsk: "Demandez à un conseiller de vous le montrer.",
      stepCode: "Ouvrez l'email et montrez le code en caisse sous 24 heures.",
      inEmail: "Dans votre email",
      spamNote: "Vous ne trouvez pas l'email ? Vérifiez aussi le dossier spam.",
      restart: "Terminer, recommencer",
    },
    inactivity: {
      title: "Vous êtes encore là ?",
      countdown: "Le quiz sera réinitialisé dans",
      dismiss: "Continuer",
      restart: "Recommencer depuis le début",
    },
    admin: {
      storeStep: {
        title: "Sélectionner la Boutique",
        subtitle: "Choisissez la boutique où se trouve cet iPad",
        saveAndReturn: "✓ Enregistrer la boutique et revenir au quiz",
        goToAnalytics: "📊 Ouvrir Analytics / Manager",
        goToConsulente: "🎓 Formation Consultants",
        kioskActive: "🔒 Mode Kiosk Actif",
        kioskInactive: "🔓 Mode Kiosk",
        kioskActiveDesc: "Plein écran — barre d'adresse masquée",
        kioskInactiveDesc: "Activez pour masquer la barre du navigateur",
        kioskInstallHint: "⚠ Pour saisir (email, nom) sans casser le mode kiosk : ajoutez l'app à l'écran d'accueil de l'iPad — Partager → \"Sur l'écran d'accueil\" — et ouvrez-la depuis cette icône.",
        pendingLeads: (n) => `📥 ${n} contact(s) en attente de connexion — envoi automatique`,
        deactivate: "Désactiver",
        activate: "Activer",
      },
      pinStep: {
        confirm: "Confirmer le PIN",
        unreachable: "Impossible de vérifier le PIN : pas de connexion",
        title: "Accès Staff",
        subtitle: "Entrez le PIN pour continuer",
        cancel: "Annuler",
      },
      kioskLock: {
        pinTitle: "Désactiver le Mode Kiosk",
        pinSubtitle: "Entrez le PIN staff pour désactiver",
        lockTitle: "Écran Verrouillé",
        lockSubtitle: "Cet iPad est en mode kiosk",
        startQuiz: "Démarrer le Quiz",
        deactivateKiosk: "Désactiver le Mode Kiosk",
        tooManyAttempts: (s) => `Trop de tentatives. Réessayez dans ${s}s`,
        verifying: "Vérification…",
        cancel: "Annuler",
      },
      errorBoundary: {
        title: "Le système est momentanément hors ligne",
        subtitle: "Nous le restaurons. Il sera bientôt opérationnel — aucune action requise.",
        reload: "Recharger",
      },
    },
    questions: {
      1: "Faites-vous du sport ou de l'exercice régulièrement ?",
      2: "La musique vous accompagne-t-elle toujours, même à l'entraînement ?",
      3: "Cherchez-vous toujours à optimiser votre temps ?",
      4: "Consacrez-vous du temps chaque jour à prendre soin de vous ?",
      5: "Êtes-vous souvent en déplacement ou en voyage ?",
      6: "Aimez-vous les gadgets intelligents qui suivent santé et activité ?",
      7: "Le design et l'esthétique comptent-ils beaucoup pour vous ?",
      8: "La récupération physique et le sommeil de qualité sont-ils prioritaires ?",
    },
  },
};
