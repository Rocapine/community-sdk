// Locale-aware push copy for notify-comment / notify-like / notify-reaction / notify-message.
//
// Every string below is a neutral built-in for each of the 23 locales the UI
// package ships. An app with its own voice overrides ANY of them — per locale, per
// key — through ONE JSON secret instead of forking the function bodies (the
// way one host app had to before this existed):
//
//   supabase secrets set COMMUNITY_PUSH_COPY='{
//     "fallbackName":  { "en": "A sister", "pt-PT": "Uma irmã" },
//     "comment.title": { "pl": "Otrzymałaś komentarz" },
//     "like.one":      { "pl": "{name} polubiła twój post" },
//     "reaction.one":  { "en": "{name} prayed for you 🙏" },
//     "photo":         { "en": "📷 A picture" },
//     "reaction.many": { "en": "{name} and {count} others prayed for you 🙏",
//                        "pl": { "one": "…", "few": "…", "many": "…" } }
//   }'
//
// Placeholders: `{name}` (actor display name), `{sender}` (a message's author, in
// message.groupBody, message.groupReply and message.groupLike) and `{count}` (the number of
// OTHER people in a coalesced push). A `*.many` value is either a string or a
// `{ one, few, many, other }` object picked by the CLDR plural category of
// `{count}` for the recipient's locale (Polish needs all three; Ukrainian,
// Russian, Croatian, Czech, Slovak and Romanian one/few/other; French treats 0
// like 1; everything else is one/other).
//
// Legacy single-string secrets still apply, below the JSON and above the
// built-ins: COMMUNITY_FALLBACK_NAME (every locale's fallbackName) and
// COMMUNITY_REACTION_PUSH_TEXT (every locale's reaction.one).

type Forms = { one?: string; few?: string; many?: string; other?: string };
type CopyValue = string | Forms;
type LocaleCopy = Record<string, CopyValue>;

export type PushCopyKey =
  | "fallbackName"
  | "comment.title"
  | "reply.title"
  | "like.one"
  | "like.many"
  | "reaction.one"
  | "reaction.many"
  | "photo"
  | "message.groupBody"
  | "message.groupReply"
  | "message.groupLike"
  | "message.dmReply"
  | "message.dmLike"
  | "message.neutral"
  | "message.dmBody"
  | "message.request";

const BUILTIN: Record<string, LocaleCopy> = {
  en: {
    fallbackName: "Someone",
    photo: "📷 Photo",
    "message.groupBody": "{sender} sent a message",
    "message.groupReply": "{sender} replied to your message",
    "message.groupLike": "{sender} liked your message",
    "message.neutral": "You have a new message",
    "message.dmBody": "Sent you a message",
    "message.dmReply": "Replied to your message",
    "message.dmLike": "Liked your message",
    "message.request": "You have a new message request",
    "comment.title": "You received a comment",
    "reply.title": "You received a reply",
    "like.one": "{name} liked your post",
    "like.many": {
      one: "{name} and {count} other liked your post",
      other: "{name} and {count} others liked your post",
    },
    "reaction.one": "{name} is thinking of you",
    "reaction.many": {
      one: "{name} and {count} other are thinking of you",
      other: "{name} and {count} others are thinking of you",
    },
  },
  "pt-PT": {
    fallbackName: "Alguém",
    photo: "📷 Foto",
    "message.groupBody": "{sender} enviou uma mensagem",
    "message.groupReply": "{sender} respondeu à tua mensagem",
    "message.groupLike": "{sender} gostou da tua mensagem",
    "message.neutral": "Tens uma nova mensagem",
    "message.dmBody": "Enviou-te uma mensagem",
    "message.dmReply": "Respondeu à tua mensagem",
    "message.dmLike": "Gostou da tua mensagem",
    "message.request": "Tens um novo pedido de mensagem",
    "comment.title": "Recebeste um comentário",
    "reply.title": "Recebeste uma resposta",
    "like.one": "{name} gostou da tua publicação",
    "like.many": {
      one: "{name} e mais {count} pessoa gostou da tua publicação",
      other: "{name} e mais {count} pessoas gostaram da tua publicação",
    },
    "reaction.one": "{name} está a pensar em ti",
    "reaction.many": {
      one: "{name} e mais {count} pessoa está a pensar em ti",
      other: "{name} e mais {count} pessoas estão a pensar em ti",
    },
  },
  "pt-BR": {
    fallbackName: "Alguém",
    photo: "📷 Foto",
    "message.groupBody": "{sender} enviou uma mensagem",
    "message.groupReply": "{sender} respondeu à sua mensagem",
    "message.groupLike": "{sender} curtiu sua mensagem",
    "message.neutral": "Você tem uma nova mensagem",
    "message.dmBody": "Te enviou uma mensagem",
    "message.dmReply": "Respondeu à sua mensagem",
    "message.dmLike": "Curtiu sua mensagem",
    "message.request": "Você tem uma nova solicitação de mensagem",
    "comment.title": "Você recebeu um comentário",
    "reply.title": "Você recebeu uma resposta",
    "like.one": "{name} curtiu seu post",
    "like.many": {
      one: "{name} e mais {count} pessoa curtiu seu post",
      other: "{name} e mais {count} pessoas curtiram seu post",
    },
    "reaction.one": "{name} está pensando em você",
    "reaction.many": {
      one: "{name} e mais {count} pessoa está pensando em você",
      other: "{name} e mais {count} pessoas estão pensando em você",
    },
  },
  "es-ES": {
    fallbackName: "Alguien",
    photo: "📷 Foto",
    "message.groupBody": "{sender} ha enviado un mensaje",
    "message.groupReply": "{sender} ha respondido a tu mensaje",
    "message.groupLike": "A {sender} le ha gustado tu mensaje",
    "message.neutral": "Tienes un mensaje nuevo",
    "message.dmBody": "Te ha enviado un mensaje",
    "message.dmReply": "Ha respondido a tu mensaje",
    "message.dmLike": "Le ha gustado tu mensaje",
    "message.request": "Tienes una nueva solicitud de mensaje",
    "comment.title": "Has recibido un comentario",
    "reply.title": "Has recibido una respuesta",
    "like.one": "A {name} le ha gustado tu publicación",
    "like.many": {
      one: "A {name} y a {count} persona más les ha gustado tu publicación",
      other: "A {name} y a {count} personas más les ha gustado tu publicación",
    },
    "reaction.one": "{name} está pensando en ti",
    "reaction.many": {
      one: "{name} y {count} persona más está pensando en ti",
      other: "{name} y {count} personas más están pensando en ti",
    },
  },
  "es-419": {
    fallbackName: "Alguien",
    photo: "📷 Foto",
    "message.groupBody": "{sender} envió un mensaje",
    "message.groupReply": "{sender} respondió a tu mensaje",
    "message.groupLike": "A {sender} le gustó tu mensaje",
    "message.neutral": "Tienes un mensaje nuevo",
    "message.dmBody": "Te envió un mensaje",
    "message.dmReply": "Respondió a tu mensaje",
    "message.dmLike": "Le gustó tu mensaje",
    "message.request": "Tienes una nueva solicitud de mensaje",
    "comment.title": "Recibiste un comentario",
    "reply.title": "Recibiste una respuesta",
    "like.one": "A {name} le gustó tu publicación",
    "like.many": {
      one: "A {name} y a {count} persona más les gustó tu publicación",
      other: "A {name} y a {count} personas más les gustó tu publicación",
    },
    "reaction.one": "{name} está pensando en ti",
    "reaction.many": {
      one: "{name} y {count} persona más está pensando en ti",
      other: "{name} y {count} personas más están pensando en ti",
    },
  },
  it: {
    fallbackName: "Qualcuno",
    photo: "📷 Foto",
    "message.groupBody": "{sender} ha inviato un messaggio",
    "message.groupReply": "{sender} ha risposto al tuo messaggio",
    "message.groupLike": "A {sender} piace il tuo messaggio",
    "message.neutral": "Hai un nuovo messaggio",
    "message.dmBody": "Ti ha inviato un messaggio",
    "message.dmReply": "Ha risposto al tuo messaggio",
    "message.dmLike": "Ha messo mi piace al tuo messaggio",
    "message.request": "Hai una nuova richiesta di messaggio",
    "comment.title": "Hai ricevuto un commento",
    "reply.title": "Hai ricevuto una risposta",
    "like.one": "A {name} piace il tuo post",
    "like.many": {
      one: "A {name} e ad altra {count} persona piace il tuo post",
      other: "A {name} e ad altre {count} persone piace il tuo post",
    },
    "reaction.one": "{name} sta pensando a te",
    "reaction.many": {
      one: "{name} e altra {count} persona sta pensando a te",
      other: "{name} e altre {count} persone stanno pensando a te",
    },
  },
  pl: {
    fallbackName: "Ktoś",
    photo: "📷 Zdjęcie",
    "message.groupBody": "{sender} wysłał(a) wiadomość",
    "message.groupReply": "{sender} odpowiedział(a) na twoją wiadomość",
    "message.groupLike": "{sender} polubił(a) twoją wiadomość",
    "message.neutral": "Masz nową wiadomość",
    "message.dmBody": "Wysłał(a) ci wiadomość",
    "message.dmReply": "Odpowiedział(a) na twoją wiadomość",
    "message.dmLike": "Polubił(a) twoją wiadomość",
    "message.request": "Masz nową prośbę o wiadomość",
    "comment.title": "Masz nowy komentarz",
    "reply.title": "Masz nową odpowiedź",
    "like.one": "{name} polubił(a) twój post",
    "like.many": {
      one: "{name} i {count} inna osoba polubiły twój post",
      few: "{name} i {count} inne osoby polubiły twój post",
      many: "{name} i {count} innych osób polubiło twój post",
    },
    "reaction.one": "{name} myśli o tobie",
    "reaction.many": {
      one: "{name} i {count} inna osoba myśli o tobie",
      few: "{name} i {count} inne osoby myślą o tobie",
      many: "{name} i {count} innych osób myśli o tobie",
    },
  },
  fr: {
    fallbackName: "Quelqu'un",
    photo: "📷 Photo",
    "message.groupBody": "{sender} a envoyé un message",
    "message.groupReply": "{sender} a répondu à ton message",
    "message.groupLike": "{sender} a aimé ton message",
    "message.neutral": "Tu as un nouveau message",
    "message.dmBody": "T'a envoyé un message",
    "message.dmReply": "A répondu à ton message",
    "message.dmLike": "A aimé ton message",
    "message.request": "Tu as une nouvelle demande de message",
    "comment.title": "Tu as reçu un commentaire",
    "reply.title": "Tu as reçu une réponse",
    "like.one": "{name} a aimé ta publication",
    "like.many": {
      one: "{name} et {count} autre personne ont aimé ta publication",
      other: "{name} et {count} autres personnes ont aimé ta publication",
    },
    "reaction.one": "{name} pense à toi",
    "reaction.many": {
      one: "{name} et {count} autre personne pensent à toi",
      other: "{name} et {count} autres personnes pensent à toi",
    },
  },
  de: {
    fallbackName: "Jemand",
    photo: "📷 Foto",
    "message.groupBody": "{sender} hat eine Nachricht gesendet",
    "message.groupReply": "{sender} hat auf deine Nachricht geantwortet",
    "message.groupLike": "{sender} gefällt deine Nachricht",
    "message.neutral": "Du hast eine neue Nachricht",
    "message.dmBody": "Hat dir eine Nachricht gesendet",
    "message.dmReply": "Hat auf deine Nachricht geantwortet",
    "message.dmLike": "Gefällt deine Nachricht",
    "message.request": "Du hast eine neue Nachrichtenanfrage",
    "comment.title": "Du hast einen Kommentar erhalten",
    "reply.title": "Du hast eine Antwort erhalten",
    "like.one": "{name} gefällt dein Beitrag",
    "like.many": {
      one: "{name} und {count} weiterer Person gefällt dein Beitrag",
      other: "{name} und {count} weiteren Personen gefällt dein Beitrag",
    },
    "reaction.one": "{name} denkt an dich",
    "reaction.many": {
      one: "{name} und {count} weitere Person denken an dich",
      other: "{name} und {count} weitere Personen denken an dich",
    },
  },
  "fr-vous": {
    fallbackName: "Quelqu'un",
    photo: "📷 Photo",
    "message.groupBody": "{sender} a envoyé un message",
    "message.groupReply": "{sender} a répondu à votre message",
    "message.groupLike": "{sender} a aimé votre message",
    "message.neutral": "Vous avez un nouveau message",
    "message.dmBody": "Vous a envoyé un message",
    "message.dmReply": "A répondu à votre message",
    "message.dmLike": "A aimé votre message",
    "message.request": "Vous avez une nouvelle demande de message",
    "comment.title": "Vous avez reçu un commentaire",
    "reply.title": "Vous avez reçu une réponse",
    "like.one": "{name} a aimé votre publication",
    "like.many": {
      one: "{name} et {count} autre personne ont aimé votre publication",
      other: "{name} et {count} autres personnes ont aimé votre publication",
    },
    "reaction.one": "{name} pense à vous",
    "reaction.many": {
      one: "{name} et {count} autre personne pensent à vous",
      other: "{name} et {count} autres personnes pensent à vous",
    },
  },
  ko: {
    fallbackName: "누군가",
    photo: "📷 사진",
    "message.groupBody": "{sender}님이 메시지를 보냈어요",
    "message.groupReply": "{sender}님이 내 메시지에 답장했어요",
    "message.groupLike": "{sender}님이 내 메시지를 좋아해요",
    "message.neutral": "새 메시지가 있어요",
    "message.dmBody": "나에게 메시지를 보냈어요",
    "message.dmReply": "내 메시지에 답장했어요",
    "message.dmLike": "내 메시지를 좋아해요",
    "message.request": "새 메시지 요청이 있어요",
    "comment.title": "새 댓글이 달렸어요",
    "reply.title": "새 답글이 달렸어요",
    "like.one": "{name}님이 내 게시글을 좋아해요",
    "like.many": {
      one: "{name}님 외 {count}명이 내 게시글을 좋아해요",
      other: "{name}님 외 {count}명이 내 게시글을 좋아해요",
    },
    "reaction.one": "{name}님이 나를 생각하고 있어요",
    "reaction.many": {
      one: "{name}님 외 {count}명이 나를 생각하고 있어요",
      other: "{name}님 외 {count}명이 나를 생각하고 있어요",
    },
  },
  ro: {
    fallbackName: "Cineva",
    photo: "📷 Fotografie",
    "message.groupBody": "{sender} a trimis un mesaj",
    "message.groupReply": "{sender} a răspuns la mesajul tău",
    "message.groupLike": "{sender} a apreciat mesajul tău",
    "message.neutral": "Ai un mesaj nou",
    "message.dmBody": "Ți-a trimis un mesaj",
    "message.dmReply": "A răspuns la mesajul tău",
    "message.dmLike": "Ți-a apreciat mesajul",
    "message.request": "Ai o nouă cerere de mesaj",
    "comment.title": "Ai primit un comentariu",
    "reply.title": "Ai primit un răspuns",
    "like.one": "{name} a apreciat postarea ta",
    "like.many": {
      one: "{name} și încă o persoană au apreciat postarea ta",
      few: "{name} și încă {count} persoane au apreciat postarea ta",
      other: "{name} și încă {count} de persoane au apreciat postarea ta",
    },
    "reaction.one": "{name} se gândește la tine",
    "reaction.many": {
      one: "{name} și încă o persoană se gândesc la tine",
      few: "{name} și încă {count} persoane se gândesc la tine",
      other: "{name} și încă {count} de persoane se gândesc la tine",
    },
  },
  uk: {
    fallbackName: "Хтось",
    photo: "📷 Фото",
    "message.groupBody": "{sender} надіслав(ла) повідомлення",
    "message.groupReply": "{sender} відповів(ла) на твоє повідомлення",
    "message.groupLike": "{sender} вподобав(ла) твоє повідомлення",
    "message.neutral": "У тебе нове повідомлення",
    "message.dmBody": "Надіслав(ла) тобі повідомлення",
    "message.dmReply": "Відповів(ла) на твоє повідомлення",
    "message.dmLike": "Вподобав(ла) твоє повідомлення",
    "message.request": "У тебе новий запит на повідомлення",
    "comment.title": "У тебе новий коментар",
    "reply.title": "У тебе нова відповідь",
    "like.one": "{name} вподобав(ла) твій допис",
    "like.many": {
      one: "{name} і ще {count} людина вподобали твій допис",
      few: "{name} і ще {count} людини вподобали твій допис",
      other: "{name} і ще {count} людей вподобали твій допис",
    },
    "reaction.one": "{name} думає про тебе",
    "reaction.many": {
      one: "{name} і ще {count} людина думають про тебе",
      few: "{name} і ще {count} людини думають про тебе",
      other: "{name} і ще {count} людей думають про тебе",
    },
  },
  nl: {
    fallbackName: "Iemand",
    photo: "📷 Foto",
    "message.groupBody": "{sender} heeft een bericht gestuurd",
    "message.groupReply": "{sender} heeft op je bericht gereageerd",
    "message.groupLike": "{sender} vindt je bericht leuk",
    "message.neutral": "Je hebt een nieuw bericht",
    "message.dmBody": "Heeft je een bericht gestuurd",
    "message.dmReply": "Heeft op je bericht gereageerd",
    "message.dmLike": "Vindt je bericht leuk",
    "message.request": "Je hebt een nieuw berichtverzoek",
    "comment.title": "Je hebt een reactie ontvangen",
    "reply.title": "Je hebt een antwoord ontvangen",
    "like.one": "{name} vindt je post leuk",
    "like.many": {
      one: "{name} en {count} ander vinden je post leuk",
      other: "{name} en {count} anderen vinden je post leuk",
    },
    "reaction.one": "{name} denkt aan je",
    "reaction.many": {
      one: "{name} en {count} ander denken aan je",
      other: "{name} en {count} anderen denken aan je",
    },
  },
  ru: {
    fallbackName: "Кто-то",
    photo: "📷 Фото",
    "message.groupBody": "{sender} отправил(а) сообщение",
    "message.groupReply": "{sender} ответил(а) на твоё сообщение",
    "message.groupLike": "{sender} оценил(а) твоё сообщение",
    "message.neutral": "У тебя новое сообщение",
    "message.dmBody": "Отправил(а) тебе сообщение",
    "message.dmReply": "Ответил(а) на твоё сообщение",
    "message.dmLike": "Оценил(а) твоё сообщение",
    "message.request": "У тебя новый запрос на сообщение",
    "comment.title": "У тебя новый комментарий",
    "reply.title": "У тебя новый ответ",
    "like.one": "{name} оценил(а) твой пост",
    "like.many": {
      one: "{name} и ещё {count} человек оценили твой пост",
      few: "{name} и ещё {count} человека оценили твой пост",
      other: "{name} и ещё {count} человек оценили твой пост",
    },
    "reaction.one": "{name} думает о тебе",
    "reaction.many": {
      one: "{name} и ещё {count} человек думают о тебе",
      few: "{name} и ещё {count} человека думают о тебе",
      other: "{name} и ещё {count} человек думают о тебе",
    },
  },
  el: {
    fallbackName: "Κάποιος",
    photo: "📷 Φωτογραφία",
    "message.groupBody": "{sender} έστειλε ένα μήνυμα",
    "message.groupReply": "{sender} απάντησε στο μήνυμά σου",
    "message.groupLike": "{sender} έκανε like στο μήνυμά σου",
    "message.neutral": "Έχεις ένα νέο μήνυμα",
    "message.dmBody": "Σού έστειλε ένα μήνυμα",
    "message.dmReply": "Απάντησε στο μήνυμά σου",
    "message.dmLike": "Έκανε like στο μήνυμά σου",
    "message.request": "Έχεις ένα νέο αίτημα μηνύματος",
    "comment.title": "Έλαβες ένα σχόλιο",
    "reply.title": "Έλαβες μια απάντηση",
    "like.one": "{name} έκανε like στη δημοσίευσή σου",
    "like.many": {
      one: "{name} και {count} ακόμα άτομο έκαναν like στη δημοσίευσή σου",
      other: "{name} και {count} ακόμα άτομα έκαναν like στη δημοσίευσή σου",
    },
    "reaction.one": "{name} σε σκέφτεται",
    "reaction.many": {
      one: "{name} και {count} ακόμα άτομο σε σκέφτονται",
      other: "{name} και {count} ακόμα άτομα σε σκέφτονται",
    },
  },
  hu: {
    fallbackName: "Valaki",
    photo: "📷 Fotó",
    "message.groupBody": "{sender} üzenetet küldött",
    "message.groupReply": "{sender} válaszolt az üzenetedre",
    "message.groupLike": "{sender} kedvelte az üzenetedet",
    "message.neutral": "Új üzeneted érkezett",
    "message.dmBody": "Üzenetet küldött neked",
    "message.dmReply": "Válaszolt az üzenetedre",
    "message.dmLike": "Kedvelte az üzenetedet",
    "message.request": "Új üzenetkérésed érkezett",
    "comment.title": "Hozzászólást kaptál",
    "reply.title": "Választ kaptál",
    "like.one": "{name} kedvelte a bejegyzésedet",
    "like.many": {
      one: "{name} és még {count} ember kedvelte a bejegyzésedet",
      other: "{name} és még {count} ember kedvelte a bejegyzésedet",
    },
    "reaction.one": "{name} gondol rád",
    "reaction.many": {
      one: "{name} és még {count} ember gondol rád",
      other: "{name} és még {count} ember gondol rád",
    },
  },
  sv: {
    fallbackName: "Någon",
    photo: "📷 Foto",
    "message.groupBody": "{sender} skickade ett meddelande",
    "message.groupReply": "{sender} svarade på ditt meddelande",
    "message.groupLike": "{sender} gillade ditt meddelande",
    "message.neutral": "Du har ett nytt meddelande",
    "message.dmBody": "Skickade ett meddelande till dig",
    "message.dmReply": "Svarade på ditt meddelande",
    "message.dmLike": "Gillade ditt meddelande",
    "message.request": "Du har en ny meddelandeförfrågan",
    "comment.title": "Du har fått en kommentar",
    "reply.title": "Du har fått ett svar",
    "like.one": "{name} gillade ditt inlägg",
    "like.many": {
      one: "{name} och {count} annan gillade ditt inlägg",
      other: "{name} och {count} andra gillade ditt inlägg",
    },
    "reaction.one": "{name} tänker på dig",
    "reaction.many": {
      one: "{name} och {count} annan tänker på dig",
      other: "{name} och {count} andra tänker på dig",
    },
  },
  nb: {
    fallbackName: "Noen",
    photo: "📷 Bilde",
    "message.groupBody": "{sender} sendte en melding",
    "message.groupReply": "{sender} svarte på meldingen din",
    "message.groupLike": "{sender} likte meldingen din",
    "message.neutral": "Du har en ny melding",
    "message.dmBody": "Sendte deg en melding",
    "message.dmReply": "Svarte på meldingen din",
    "message.dmLike": "Likte meldingen din",
    "message.request": "Du har en ny meldingsforespørsel",
    "comment.title": "Du har fått en kommentar",
    "reply.title": "Du har fått et svar",
    "like.one": "{name} likte innlegget ditt",
    "like.many": {
      one: "{name} og {count} annen likte innlegget ditt",
      other: "{name} og {count} andre likte innlegget ditt",
    },
    "reaction.one": "{name} tenker på deg",
    "reaction.many": {
      one: "{name} og {count} annen tenker på deg",
      other: "{name} og {count} andre tenker på deg",
    },
  },
  da: {
    fallbackName: "Nogen",
    photo: "📷 Foto",
    "message.groupBody": "{sender} sendte en besked",
    "message.groupReply": "{sender} svarede på din besked",
    "message.groupLike": "{sender} synes godt om din besked",
    "message.neutral": "Du har en ny besked",
    "message.dmBody": "Sendte dig en besked",
    "message.dmReply": "Svarede på din besked",
    "message.dmLike": "Synes godt om din besked",
    "message.request": "Du har en ny beskedanmodning",
    "comment.title": "Du har fået en kommentar",
    "reply.title": "Du har fået et svar",
    "like.one": "{name} synes godt om dit opslag",
    "like.many": {
      one: "{name} og {count} anden synes godt om dit opslag",
      other: "{name} og {count} andre synes godt om dit opslag",
    },
    "reaction.one": "{name} tænker på dig",
    "reaction.many": {
      one: "{name} og {count} anden tænker på dig",
      other: "{name} og {count} andre tænker på dig",
    },
  },
  hr: {
    fallbackName: "Netko",
    photo: "📷 Fotografija",
    "message.groupBody": "{sender} je poslao/la poruku",
    "message.groupReply": "{sender} je odgovorio/la na tvoju poruku",
    "message.groupLike": "{sender} je lajkao/la tvoju poruku",
    "message.neutral": "Imaš novu poruku",
    "message.dmBody": "Poslao/la ti je poruku",
    "message.dmReply": "Odgovorio/la je na tvoju poruku",
    "message.dmLike": "Lajkao/la je tvoju poruku",
    "message.request": "Imaš novi zahtjev za poruku",
    "comment.title": "Imaš novi komentar",
    "reply.title": "Imaš novi odgovor",
    "like.one": "{name} je lajkao/la tvoju objavu",
    "like.many": {
      one: "{name} i još {count} osoba lajkali su tvoju objavu",
      few: "{name} i još {count} osobe lajkali su tvoju objavu",
      other: "{name} i još {count} osoba lajkali su tvoju objavu",
    },
    "reaction.one": "{name} misli na tebe",
    "reaction.many": {
      one: "{name} i još {count} osoba misle na tebe",
      few: "{name} i još {count} osobe misle na tebe",
      other: "{name} i još {count} osoba misle na tebe",
    },
  },
  sk: {
    fallbackName: "Niekto",
    photo: "📷 Fotka",
    "message.groupBody": "{sender} poslal(a) správu",
    "message.groupReply": "{sender} odpovedal(a) na tvoju správu",
    "message.groupLike": "{sender} dal(a) like tvojej správe",
    "message.neutral": "Máš novú správu",
    "message.dmBody": "Poslal(a) ti správu",
    "message.dmReply": "Odpovedal(a) na tvoju správu",
    "message.dmLike": "Dal(a) like tvojej správe",
    "message.request": "Máš novú žiadosť o správu",
    "comment.title": "Máš nový komentár",
    "reply.title": "Máš novú odpoveď",
    "like.one": "{name} dal(a) like tvojmu príspevku",
    "like.many": {
      one: "{name} a {count} ďalší dali like tvojmu príspevku",
      few: "{name} a {count} ďalší dali like tvojmu príspevku",
      other: "{name} a {count} ďalších dali like tvojmu príspevku",
    },
    "reaction.one": "{name} myslí na teba",
    "reaction.many": {
      one: "{name} a {count} ďalší myslia na teba",
      few: "{name} a {count} ďalší myslia na teba",
      other: "{name} a {count} ďalších myslia na teba",
    },
  },
  cs: {
    fallbackName: "Někdo",
    photo: "📷 Fotka",
    "message.groupBody": "{sender} poslal(a) zprávu",
    "message.groupReply": "{sender} odpověděl(a) na tvou zprávu",
    "message.groupLike": "{sender} ocenil(a) tvou zprávu",
    "message.neutral": "Máš novou zprávu",
    "message.dmBody": "Poslal(a) ti zprávu",
    "message.dmReply": "Odpověděl(a) na tvou zprávu",
    "message.dmLike": "Ocenil(a) tvou zprávu",
    "message.request": "Máš novou žádost o zprávu",
    "comment.title": "Máš nový komentář",
    "reply.title": "Máš novou odpověď",
    "like.one": "{name} ocenil(a) tvůj příspěvek",
    "like.many": {
      one: "{name} a {count} další ocenili tvůj příspěvek",
      few: "{name} a {count} další ocenili tvůj příspěvek",
      other: "{name} a {count} dalších ocenili tvůj příspěvek",
    },
    "reaction.one": "{name} myslí na tebe",
    "reaction.many": {
      one: "{name} a {count} další myslí na tebe",
      few: "{name} a {count} další myslí na tebe",
      other: "{name} a {count} dalších myslí na tebe",
    },
  },
};

// Same rule set as the UI package's `pluralCategory` (packages/ui/src/i18n.ts).
export function pluralCategory(locale: string, n: number): keyof Forms {
  const lang = locale.split("-")[0]?.toLowerCase();
  const m10 = n % 10;
  const m100 = n % 100;
  if (lang === "pl") {
    if (n === 1) return "one";
    if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return "few";
    return "many";
  }
  if (lang === "uk" || lang === "ru" || lang === "hr") {
    if (m10 === 1 && m100 !== 11) return "one";
    if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return "few";
    return "other";
  }
  if (lang === "cs" || lang === "sk") {
    if (n === 1) return "one";
    if (n >= 2 && n <= 4) return "few";
    return "other";
  }
  if (lang === "ro") {
    if (n === 1) return "one";
    if (n === 0 || (m100 >= 2 && m100 <= 19)) return "few";
    return "other";
  }
  if (lang === "fr") return n === 0 || n === 1 ? "one" : "other";
  return n === 1 ? "one" : "other";
}

function parseOverrides(): Record<string, Record<string, CopyValue>> {
  const raw = Deno.env.get("COMMUNITY_PUSH_COPY");
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch (e) {
    console.error("community-sdk: COMMUNITY_PUSH_COPY is not valid JSON, ignoring it", e);
    return {};
  }
}

const OVERRIDES = parseOverrides();
const LEGACY_FALLBACK_NAME = Deno.env.get("COMMUNITY_FALLBACK_NAME");
const LEGACY_REACTION_ONE = Deno.env.get("COMMUNITY_REACTION_PUSH_TEXT");

/** `es-MX` → `es-ES`, `pt-AO` → `pt-PT`, `fr-CA` → `fr`, `no` → `nb`; unknown → `en`. */
function resolveLocale(locale: string | null | undefined): string {
  if (!locale) return "en";
  if (BUILTIN[locale]) return locale;
  const lang = locale.split("-")[0].toLowerCase();
  if (BUILTIN[lang]) return lang;
  if (lang === "es") return "es-ES";
  if (lang === "pt") return "pt-PT";
  if (lang === "no") return "nb";
  return "en";
}

function pick(key: PushCopyKey, locale: string, exact: string | null | undefined): CopyValue {
  const overrideByLocale = OVERRIDES[key] ?? {};
  // Override lookup: exact locale as sent by the client, then the resolved one.
  const override =
    (exact ? overrideByLocale[exact] : undefined) ??
    overrideByLocale[locale] ??
    overrideByLocale[locale.split("-")[0]];
  if (override !== undefined) return override;
  if (key === "fallbackName" && LEGACY_FALLBACK_NAME) return LEGACY_FALLBACK_NAME;
  if (key === "reaction.one" && LEGACY_REACTION_ONE) return LEGACY_REACTION_ONE;
  return BUILTIN[locale][key] ?? BUILTIN.en[key];
}

type Params = { name?: string; sender?: string; count?: number };

function fill(template: string, params: Params): string {
  return template
    .replace(/\{name\}/g, params.name ?? "")
    .replace(/\{sender\}/g, params.sender ?? "")
    .replace(/\{count\}/g, params.count === undefined ? "" : String(params.count));
}

/** Push/inbox excerpt: the first 140 characters, or `photo` for an image-only item. */
export function excerptOrPhoto(content: string, photo: string): string {
  if (!content.trim()) return photo;
  return content.length > 140 ? `${content.slice(0, 137)}...` : content;
}

/** A group message push body per `pushPreview`: `none` never names anyone, `sender`
 * names the author only, `full` is "Sender: text" (120 chars, "📷 Photo" for an image).
 * `reply`: the message answers one of the recipient's, so it reads "Sender replied to
 * you" (and "Sender replied to you: text" in full). */
export function groupMessageBody(
  copy: ReturnType<typeof pushCopy>,
  preview: string,
  sender: string,
  body: string | null,
  hasImage: boolean,
  reply = false,
): string {
  if (preview === "none") return copy.text("message.neutral");
  const lead = reply ? copy.text("message.groupReply", { sender }) : sender;
  const text = preview === "full" ? body?.trim() || (hasImage ? copy.text("photo") : "") : "";
  if (!text) return reply ? lead : copy.text("message.groupBody", { sender });
  const line = `${lead}: ${text}`;
  return line.length > 120 ? `${line.slice(0, 117)}...` : line;
}

/** Copy resolver for one recipient (`profiles.locale`). */
export function pushCopy(recipientLocale: string | null | undefined) {
  const locale = resolveLocale(recipientLocale);
  const text = (key: PushCopyKey, params: Params = {}): string => {
    const value = pick(key, locale, recipientLocale);
    if (typeof value === "string") return fill(value, params);
    const category = pluralCategory(locale, params.count ?? 0);
    const form =
      value[category] ??
      value.other ??
      value.many ??
      value.one ??
      // A partial override object: fall through to the built-in forms.
      (() => {
        const builtin = BUILTIN[locale][key] ?? BUILTIN.en[key];
        return typeof builtin === "string"
          ? builtin
          : (builtin[category] ?? builtin.other ?? builtin.many ?? builtin.one ?? "");
      })();
    return fill(form, params);
  };
  return { locale, fallbackName: text("fallbackName"), text };
}
