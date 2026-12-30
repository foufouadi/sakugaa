export const CONTACT_LIMITS = { email: 254, message: 5000 } as const;

/** De quoi parle le message. « pencil » : un crayon de couleur par sujet. « subject » : ce que lit le propriétaire du site. */
export const CONTACT_TOPICS = {
    opinion: { label: "What I think", question: "What do you think of the site?", pencil: '#D23B2A', hint: "What you like, what annoys you, what's missing…", subject: 'Avis' },
    idea: { label: "An idea", question: "What's your idea?", pencil: '#2B5FC7', hint: "It would be nice if…", subject: 'Idée' },
    problem: { label: "A bug", question: "What's broken?", pencil: '#B45309', hint: "What happened, and on which page or clip?", subject: 'Problème' },
    removal: { label: "Remove a clip", question: "Which clip should go?", pencil: '#23784B', hint: "The link of the clip, and why it should go", subject: 'Retrait d’un clip' },
} as const;
export type ContactTopic = keyof typeof CONTACT_TOPICS;

/** « email » : null quand la personne n'attend pas de réponse. */
interface ContactMessage { topic: ContactTopic; email: string | null; message: string }

const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

/** Renvoie un message nettoyé, ou null s'il est vide ou trop long, ou si l'adresse laissée est fausse. */
export function parseContact(body: unknown): ContactMessage | null {
    if (typeof body !== 'object' || body === null) return null;
    const read = (key: string) => {
        const value = (body as Record<string, unknown>)[key];
        return typeof value === 'string' ? value.trim() : '';
    };
    const [topic, email, message] = [read('topic'), read('email'), read('message')];
    if (!message || message.length > CONTACT_LIMITS.message) return null;
    if (email && (email.length > CONTACT_LIMITS.email || !EMAIL.test(email))) return null;
    return { topic: Object.hasOwn(CONTACT_TOPICS, topic) ? topic as ContactTopic : 'opinion', email: email || null, message };
}

const escapeHtml = (text: string) =>
    text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

/** Début du message, pour le reconnaître dans la boîte de réception. */
const PREVIEW = 60;

/** E-mail reçu par le propriétaire du site, en version texte et HTML. */
export function contactEmail({ topic, email, message }: ContactMessage) {
    const { subject } = CONTACT_TOPICS[topic];
    const line = message.replace(/\s+/g, ' ');
    const note = email ? `Réponds à cet e-mail pour écrire directement à ${email}.` : "Pas d'adresse laissée : cette personne n'attend pas de réponse.";
    return {
        subject: `[Sakugaa] ${subject} : ${line.length > PREVIEW ? `${line.slice(0, PREVIEW).trimEnd()}…` : line}`,
        text: `${subject}\n\n${message}\n\n--\n${note}`,
        html: `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px 16px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:28px">
<p style="margin:0 0 20px;font-size:20px;font-weight:bold">${escapeHtml(subject)}</p>
<div style="border-top:1px solid #e5e7eb;padding:20px 0;font-size:16px;line-height:1.6;white-space:pre-wrap;word-break:break-word">${escapeHtml(message)}</div>
<p style="margin:0;border-top:1px solid #e5e7eb;padding-top:16px;font-size:13px;color:#6b7280">${escapeHtml(note)}</p>
</div></body></html>`,
    };
}
