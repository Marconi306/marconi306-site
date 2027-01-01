export const texts = {
  it: {
    title: 'Self check-in', langName: 'Italiano',
    formTitle: 'Registrazione ospiti', formText: 'Bastano pochi minuti e un documento per ogni ospite.',
    haveStarted: 'Ti sei già registrato?', recoverText: 'Inserisci la tua email: ti invieremo un link personale per ritrovare la tua registrazione.',
    recover: 'Inviami il link', recoverSent: 'Se esiste una registrazione con questa email, riceverai un link tra pochi istanti.', loading: 'Un momento…',
    datesNote: 'Sono le date della tua prenotazione: se non le cambi, ricevi subito le istruzioni.',
    arrival: 'Arrivo', departure: 'Partenza', guestsCount: 'Numero di ospiti', one: '1 ospite', two: '2 ospiti',
    document: 'Documento ospite {n}', tile: 'Fotografa o carica', change: 'Cambia foto', passport: 'È un passaporto: basta la pagina con la foto', missingPhoto: 'Manca: {side}.',
    dataPage: 'Pagina con la foto', FRONT: 'Fronte', BACK: 'Retro', BOTH: 'Fronte e retro', takePhoto: 'Fotografa', chooseFile: 'Carica un file', remove: 'Elimina', close: 'Chiudi', cancel: 'Annulla',
    contactTitle: 'Dove ti avvisiamo?', name: 'Il tuo nome e cognome', email: 'Email', phone: 'Cellulare (facoltativo)', phoneHint: 'Ti avviseremo su WhatsApp. Se il numero non è italiano, aggiungi il prefisso.', sms: 'Non uso WhatsApp: scrivetemi via SMS',
    privacyLabel: 'Ho letto l’', privacyLink: 'informativa sulla privacy', rulesLabel: 'Ho letto e accetto il ', rulesLink: 'regolamento della struttura',
    steps: { rules: 'Regolamento' }, rulesText: 'Poche indicazioni per un soggiorno sereno, per te e per noi.', rulesVersion: 'Versione {v}',
    send: 'Invia documenti', sending: 'Invio in corso…', sendingPhoto: 'Invio foto {n} di {tot}…',
    scan: {
      place: 'Inquadra il documento su uno sfondo a contrasto.', ready: 'Documento rilevato: scatta.', shoot: 'Scatta', opening: 'Apertura della fotocamera…', native: 'Usa la fotocamera del telefono', tryAgain: 'Riprova',
      denied: 'Non abbiamo il permesso di usare la fotocamera. Puoi consentirlo nelle impostazioni del browser o usare l’app fotocamera.', unavailable: 'La fotocamera non è disponibile in questo browser.',
      found: 'Bordi rilevati. Trascina gli angoli se serve.', notFound: 'Trascina i quattro angoli sui bordi del documento.', adjust: 'Trascina gli angoli sui bordi del documento.', corner: 'Angolo {n}: usa le frecce per spostarlo',
      both: 'Questa pagina contiene fronte e retro', auto: 'Automatico', whole: 'Tutta l’immagine', rotate: 'Ruota', crop: 'Ritaglia', tooSmall: 'L’area scelta è troppo piccola per essere leggibile.',
      preview: 'Anteprima del documento', check: 'Il testo si legge bene?', blurred: 'La foto sembra sfocata. Se il testo non si legge, ripetila.', edit: 'Modifica ritaglio', retake: 'Ripeti', other: 'Annulla', use: 'Usa questa immagine'
    },
    leave: 'Esci da questo dispositivo', leaveConfirm: 'Vuoi uscire? Per rientrare ti servirà il link via email.', leaveConfirmLink: 'Vuoi uscire? Da questo dispositivo non vedrai più le istruzioni per entrare: per riaverle dovrai scriverci su WhatsApp.',
    status: {
      SUBMITTED: ['Registrazione ricevuta', 'Grazie, hai fatto tutto! Ora ci pensiamo noi.'],
      APPROVED: ['Tutto pronto', 'La tua registrazione è approvata. Qui troverai le istruzioni per entrare.'],
      CHANGES_REQUESTED: ['Manca un ultimo dettaglio', 'Ci serve una piccola integrazione per completare la registrazione.'],
      REJECTED: ['Registrazione non approvata', 'Non abbiamo potuto approvare la registrazione. Scrivici su WhatsApp: troveremo una soluzione.'],
      REVOKED: ['Accesso sospeso', 'L’autorizzazione è stata sospesa. Scrivici su WhatsApp per qualsiasi chiarimento.'],
      CLOSED: ['Registrazione conclusa', 'Grazie per aver scelto Marconi306. I documenti che hai caricato sono stati eliminati.']
    },
    stay: {
      places: { locali: 'Dove mangiare', spiagge: 'Spiagge', trasporti: 'Come muoversi' }, moment: '{date} alle {time}', write: 'Scrivi a {name}', map: 'Apri le indicazioni', open: 'Apri la pagina',
      identityTitle: 'Tutto pronto per il tuo arrivo', identityText: 'Quando sei davanti all’ingresso, scrivici su WhatsApp e tieni a portata di mano il documento: ti riconosciamo dal vivo in pochi istanti.',
      identityHint: 'Subito dopo, qui compariranno il codice per le chiavi, il video e il Wi-Fi. Disponibili dal {from}.', arrivedMessage: 'Ciao, siamo davanti all’ingresso di Marconi306 per il check-in.',
      scheduledTitle: 'È tutto pronto per il tuo arrivo', scheduledText: 'Le istruzioni per entrare compariranno in questa pagina:', scheduledHint: 'Non serve fare altro: la pagina si aggiorna da sola. All’arrivo tieni a portata di mano il documento: potremmo chiederti un breve riconoscimento.',
      openTitle: 'Benvenuto, puoi entrare', openText: 'Le istruzioni sono personali: ti chiediamo di non condividerle. Restano visibili fino al {until}.',
      codeLabel: 'Codice della cassetta', showCode: 'Mostra il codice', hideCode: 'Nascondi il codice', codeMissing: 'Il codice non è ancora disponibile. Scrivici su WhatsApp e te lo comunichiamo subito.',
      video: 'Guarda come entrare', videoIt: 'Guarda il video in italiano', videoEn: 'Guarda il video in inglese', videoError: 'Il video non si apre. Segui i passaggi qui sotto oppure scrivici.',
      network: 'Rete', copy: 'Copia la password', copied: 'Password copiata', qr: 'QR code per collegarsi al Wi-Fi', qrOpen: 'Collega un altro dispositivo', qrHint: 'Inquadra il codice con la fotocamera dell’altro telefono.',
      guide: 'Guida al soggiorno', guideText: 'Tutto quello che può servirti, a portata di mano.', help: 'Siamo a disposizione', helpText: 'WhatsApp è il modo più rapido per contattarci.',
      endedTitle: 'Grazie di essere stato con noi', endedText: 'Il soggiorno è concluso e le istruzioni di accesso non sono più visibili. Speriamo di rivederti presto.'
    },
    timeline: ['Registrazione inviata', 'Verifica in corso', 'Ti avvisiamo noi', 'Il tuo arrivo'],
    timelineText: ['Abbiamo ricevuto i tuoi documenti.', 'Stiamo controllando che sia tutto a posto.', '', 'Qui troverai le istruzioni per entrare.'],
    notify: { WHATSAPP: 'Ti scriveremo su WhatsApp e via email.', SMS: 'Ti scriveremo via SMS e via email.', EMAIL: 'Ti scriveremo via email.', NONE: 'Ti scriveremo dove ti abbiamo mandato il link. Questa pagina si aggiorna da sola.' },
    message: 'Messaggio da Marconi306', fix: 'Completa la registrazione', refresh: 'Aggiorna lo stato', help: 'Serve aiuto? Scrivici su WhatsApp',
    errors: {
      REQUIRED: 'Campo obbligatorio.', ARRIVAL_PAST: 'La data di arrivo è già passata.', DATE_TOO_FAR: 'La data è troppo lontana.', DEPARTURE_ORDER: 'La partenza deve essere dopo l’arrivo.',
      STAY_TOO_LONG: 'Il soggiorno non può superare 90 notti.', EMAIL_INVALID: 'Controlla l’indirizzo email.', PHONE_INVALID: 'Controlla il numero di cellulare.', PHONE_PREFIX: 'Aggiungi il prefisso internazionale, per esempio +39.', PRIVACY_REQUIRED: 'Leggi l’informativa e spunta la casella.',
      RULES_REQUIRED: 'Per continuare è necessario accettare il regolamento.', RULES_CHANGED: 'Il regolamento è stato aggiornato: leggilo e accettalo di nuovo.',
      FILE_TYPE: 'Formato non supportato. Usa JPG, PNG, HEIC o PDF.', FILE_TOO_BIG: 'Il file è troppo grande.', FILE_UNREADABLE: 'Non riusciamo ad aprire questo file. Prova con una foto.', HEIC_FAILED: 'Non riusciamo a convertire questa foto HEIC. Prova a scattarla da qui o usa un JPG.', PDF_LOCKED: 'Il PDF è protetto da password.', PDF_PAGES: 'Il PDF ha troppe pagine: carica solo il documento.', IMAGE_SIZE: 'L’immagine è troppo piccola per essere leggibile.',
      SESSION_EXPIRED: 'La sessione è scaduta. Richiedi un nuovo link via email o scrivici su WhatsApp.', RESUME_INVALID: 'Questo link è scaduto o è già stato usato. Puoi richiederne un altro qui sotto.',
      RATE_LIMITED: 'Troppi tentativi. Riprova più tardi.', INCOMPLETE: 'Manca ancora qualche informazione: controlla la pagina.', NETWORK: 'Connessione assente o instabile. Riprova.', GENERIC: 'Qualcosa non ha funzionato. Riprova.'
    }
  },
  en: {
    title: 'Self check-in', langName: 'English',
    formTitle: 'Guest registration', formText: 'It only takes a few minutes and one document per guest.',
    haveStarted: 'Already registered?', recoverText: 'Enter your email and we will send you a personal link to find your registration.',
    recover: 'Send me the link', recoverSent: 'If there is a registration for this email, you will receive a link shortly.', loading: 'One moment…',
    datesNote: 'These are your booking dates: leave them as they are to get your instructions straight away.',
    arrival: 'Arrival', departure: 'Departure', guestsCount: 'Number of guests', one: '1 guest', two: '2 guests',
    document: 'Document, guest {n}', tile: 'Take a photo or upload', change: 'Change photo', passport: 'It is a passport: only the photo page is needed', missingPhoto: 'Missing: {side}.',
    dataPage: 'Photo page', FRONT: 'Front', BACK: 'Back', BOTH: 'Front and back', takePhoto: 'Take a photo', chooseFile: 'Upload a file', remove: 'Delete', close: 'Close', cancel: 'Cancel',
    contactTitle: 'Where can we reach you?', name: 'Your full name', email: 'Email', phone: 'Mobile (optional)', phoneHint: 'We will write to you on WhatsApp. Include the country code.', sms: 'I do not use WhatsApp: send me a text message',
    privacyLabel: 'I have read the ', privacyLink: 'privacy notice', rulesLabel: 'I have read and accept the ', rulesLink: 'house rules',
    steps: { rules: 'House rules' }, rulesText: 'A few simple guidelines for a pleasant stay, for you and for us.', rulesVersion: 'Version {v}',
    send: 'Send documents', sending: 'Sending…', sendingPhoto: 'Sending photo {n} of {tot}…',
    scan: {
      place: 'Place the document on a contrasting background.', ready: 'Document detected: take the photo.', shoot: 'Take photo', opening: 'Opening the camera…', native: 'Use the phone camera', tryAgain: 'Try again',
      denied: 'We do not have permission to use the camera. You can allow it in your browser settings or use the camera app.', unavailable: 'The camera is not available in this browser.',
      found: 'Edges detected. Drag the corners if needed.', notFound: 'Drag the four corners to the edges of the document.', adjust: 'Drag the corners to the edges of the document.', corner: 'Corner {n}: use the arrow keys to move it',
      both: 'This page contains front and back', auto: 'Automatic', whole: 'Whole image', rotate: 'Rotate', crop: 'Crop', tooSmall: 'The selected area is too small to be readable.',
      preview: 'Document preview', check: 'Is the text easy to read?', blurred: 'The photo looks blurred. If the text is not readable, please retake it.', edit: 'Edit crop', retake: 'Retake', other: 'Cancel', use: 'Use this image'
    },
    leave: 'Sign out of this device', leaveConfirm: 'Sign out? You will need the email link to come back.', leaveConfirmLink: 'Sign out? You will no longer see your entry instructions on this device: to get them back you will need to message us on WhatsApp.',
    status: {
      SUBMITTED: ['Registration received', 'Thank you, you are all done! We will take it from here.'],
      APPROVED: ['All set', 'Your registration is approved. Your entry instructions will appear here.'],
      CHANGES_REQUESTED: ['One last detail', 'We need a small addition to complete your registration.'],
      REJECTED: ['Registration not approved', 'We were unable to approve your registration. Message us on WhatsApp and we will find a solution.'],
      REVOKED: ['Access suspended', 'Your authorisation has been suspended. Message us on WhatsApp if you have any questions.'],
      CLOSED: ['Registration closed', 'Thank you for choosing Marconi306. The documents you uploaded have been deleted.']
    },
    stay: {
      places: { locali: 'Where to eat', spiagge: 'Beaches', trasporti: 'Getting around' }, moment: '{date} at {time}', write: 'Message {name}', map: 'Open directions', open: 'Open page',
      identityTitle: 'Everything is ready for your arrival', identityText: 'When you are at the entrance, message us on WhatsApp and keep your document to hand: we will do a brief live identity check.',
      identityHint: 'Right after that, the key code, the video and the Wi-Fi details will appear here. Available from {from}.', arrivedMessage: 'Hello, we are at the entrance of Marconi306 for check-in.',
      scheduledTitle: 'Everything is ready for your arrival', scheduledText: 'Your entry instructions will appear on this page:', scheduledHint: 'There is nothing else to do: the page updates by itself. Please keep your document to hand on arrival: we may ask for a brief identity check.',
      openTitle: 'Welcome, you can come in', openText: 'These instructions are personal: please do not share them. They stay visible until {until}.',
      codeLabel: 'Mailbox code', showCode: 'Show the code', hideCode: 'Hide the code', codeMissing: 'The code is not available yet. Message us on WhatsApp and we will send it to you right away.',
      video: 'See how to get in', videoIt: 'Watch the video in Italian', videoEn: 'Watch the video in English', videoError: 'The video does not open. Follow the steps below or message us.',
      network: 'Network', copy: 'Copy the password', copied: 'Password copied', qr: 'QR code to join the Wi-Fi', qrOpen: 'Connect another device', qrHint: 'Point the other phone’s camera at the code.',
      guide: 'Your stay guide', guideText: 'Everything you may need, close at hand.', help: 'We are here to help', helpText: 'WhatsApp is the quickest way to reach us.',
      endedTitle: 'Thank you for staying with us', endedText: 'Your stay has ended and the entry instructions are no longer visible. We hope to see you again soon.'
    },
    timeline: ['Registration sent', 'Being checked', 'We will let you know', 'Your arrival'],
    timelineText: ['We have received your documents.', 'We are making sure everything is in order.', '', 'Your entry instructions will appear here.'],
    notify: { WHATSAPP: 'We will write to you on WhatsApp and by email.', SMS: 'We will write to you by text message and email.', EMAIL: 'We will write to you by email.', NONE: 'We will write to you where we sent you the link. This page updates by itself.' },
    message: 'Message from Marconi306', fix: 'Complete registration', refresh: 'Refresh status', help: 'Need help? Message us on WhatsApp',
    errors: {
      REQUIRED: 'This field is required.', ARRIVAL_PAST: 'The arrival date has already passed.', DATE_TOO_FAR: 'This date is too far ahead.', DEPARTURE_ORDER: 'Departure must be after arrival.',
      STAY_TOO_LONG: 'Stays cannot exceed 90 nights.', EMAIL_INVALID: 'Please check the email address.', PHONE_INVALID: 'Please check the mobile number.', PHONE_PREFIX: 'Add the country code, for example +44.', PRIVACY_REQUIRED: 'Please read the notice and tick the box.',
      RULES_REQUIRED: 'You need to accept the house rules to continue.', RULES_CHANGED: 'The house rules have been updated: please read and accept them again.',
      FILE_TYPE: 'Unsupported format. Use JPG, PNG, HEIC or PDF.', FILE_TOO_BIG: 'The file is too large.', FILE_UNREADABLE: 'We cannot open this file. Try taking a photo.', HEIC_FAILED: 'We cannot convert this HEIC photo. Try taking it from here or use a JPG.', PDF_LOCKED: 'The PDF is password protected.', PDF_PAGES: 'The PDF has too many pages: upload only the document.', IMAGE_SIZE: 'The image is too small to be readable.',
      SESSION_EXPIRED: 'Your session has expired. Request a new link by email or message us on WhatsApp.', RESUME_INVALID: 'This link has expired or has already been used. You can request a new one below.',
      RATE_LIMITED: 'Too many attempts. Please try again later.', INCOMPLETE: 'Some information is still missing: please check the page.', NETWORK: 'No connection or unstable network. Please try again.', GENERIC: 'Something went wrong. Please try again.'
    }
  }
};
