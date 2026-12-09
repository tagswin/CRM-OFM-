export type Lang = "fr" | "en";

/** French source string → English. Every displayed string uses the French text as the key. */
const en: Record<string, string> = {
  Recrutement: "Recruitment",
  Campagnes: "Campaigns",
  Comptes: "Accounts",
  Équipe: "Team",
  "Mon compte": "My account",
  Déconnexion: "Log out",
  "Mode sombre": "Dark mode",
  "Mode clair": "Light mode",
  "Rejoindre 6FO": "Join 6FO",
  "Espace client": "Client area",
  Connexion: "Log in",
  Gratuit: "Free",
  Entreprise: "Enterprise",
  "Erreur réseau": "Network error",
  "Vous n'avez pas accès à cette action": "You don't have access to this action",
  "La demande est invalide": "The request is invalid",
  "Veuillez vous reconnecter": "Please log in again",
  "Élément introuvable": "Item not found",
  "Trop de demandes, veuillez patienter": "Too many requests, please wait",
  "Une erreur est survenue, réessayez": "Something went wrong, try again",
  "Le CRM des agences de créatrices": "The CRM for creator agencies",
  "Recrutement, comptes et coach IA au même endroit.":
    "Recruitment, accounts and an AI coach in one place.",
  "Bon retour": "Welcome back",
  "Connectez-vous pour accéder à l'espace client.": "Log in to access the client area.",
  Email: "Email",
  "Mot de passe": "Password",
  "Mot de passe oublié ?": "Forgot password?",
  "Connexion…": "Logging in…",
  "Pas encore de compte ?": "No account yet?",
  Inscription: "Sign up",
  "Continuer avec Google": "Continue with Google",
  ou: "or",
  "Email ou mot de passe incorrect.": "Incorrect email or password.",
  "Créer un compte": "Create an account",
  "Un code à 6 chiffres confirme votre adresse email.":
    "A 6-digit code confirms your email address.",
  Nom: "Name",
  Facultatif: "Optional",
  "Créer mon compte": "Create my account",
  "Création…": "Creating…",
  "Un code à 6 chiffres a été envoyé à {email}.": "A 6-digit code was sent to {email}.",
  "Code à 6 chiffres": "6-digit code",
  Vérifier: "Verify",
  "Vérification…": "Checking…",
  "Renvoyer le code": "Resend the code",
  "Déjà un compte ?": "Already have an account?",
  "Code incorrect ou expiré.": "Incorrect or expired code.",
  "Cette adresse email est déjà utilisée.": "This email address is already in use.",
  "Le mot de passe doit contenir au moins 8 caractères.": "Password must be at least 8 characters.",
  "Saisissez une adresse email valide.": "Enter a valid email address.",
  "Mot de passe oublié": "Forgot password",
  "Entrez votre email pour recevoir un lien de réinitialisation.":
    "Enter your email to receive a reset link.",
  "Envoyer le lien": "Send the link",
  "Envoi…": "Sending…",
  "Email envoyé": "Email sent",
  "Si un compte correspond, un email vient d'être envoyé.":
    "If an account matches, an email has just been sent.",
  "Retour à la connexion": "Back to log in",
  "Nouveau mot de passe": "New password",
  "Choisissez un nouveau mot de passe.": "Choose a new password.",
  Réinitialiser: "Reset",
  "Mot de passe mis à jour.": "Password updated.",
  "Lien de réinitialisation invalide ou expiré.": "Invalid or expired reset link.",
  "Se connecter": "Log in",
  "La connexion Google a échoué.": "Google sign-in failed.",
  "La connexion Google n'est pas configurée.": "Google sign-in is not configured.",
  "L'envoi de l'email a échoué.": "The email could not be sent.",
  "Veuillez vérifier votre adresse email.": "Please verify your email address.",
  "Déplier le menu": "Expand the menu",
  "Replier le menu": "Collapse the menu",
  "Page introuvable": "Page not found",
  "Aucune page ne correspond à {path}.": "No page matches {path}.",
  Accueil: "Home",
  "Fonctionnalité non incluse": "Feature not included",
  "Votre offre actuelle ne donne pas accès à cette section. Passez à une offre supérieure pour la débloquer.":
    "Your current plan does not include this section. Upgrade to a higher plan to unlock it.",
  "Votre pseudo est le nom affiché partout dans l'agence (responsables, équipe…).":
    "Your nickname is the name shown everywhere in the agency (managers, team…).",
  Pseudo: "Nickname",
  "Ex : Julien": "E.g. Julien",
  Enregistrer: "Save",
  Enregistré: "Saved",
  "L'adresse email est liée à votre connexion et ne peut pas être modifiée ici.":
    "The email address is tied to your login and cannot be changed here.",
  "Réinitialiser le mot de passe": "Reset password",
  "Envoyer un retour": "Send feedback",
  "Partagez une recommandation ou signalez un problème.":
    "Share a recommendation or report a problem.",
  Recommandation: "Recommendation",
  "Signaler un bug": "Report a bug",
  "Décrivez votre retour…": "Describe your feedback…",
  Envoyer: "Send",
  "Le message n'a pas pu être envoyé. Réessayez.": "The message could not be sent. Please try again.",
  "Merci pour votre retour": "Thanks for your feedback",
  "Votre message a bien été enregistré.": "Your message has been saved.",
  Fermer: "Close",
  "Chargement…": "Loading…",
  Menu: "Menu",
  "Les membres partagent votre vue. Par défaut en lecture seule : passez-les admin ou donnez-leur des permissions par catégorie.":
    "Members share your view. They are read-only by default: make them admins or give them permissions by category.",
  "Inviter un membre": "Invite a member",
  "Génère un lien à usage unique, valable 15 minutes.": "Generates a single-use link, valid for 15 minutes.",
  Inviter: "Invite",
  "…": "…",
  Copier: "Copy",
  Copié: "Copied",
  Propriétaire: "Owner",
  Membre: "Member",
  Admin: "Admin",
  Retirer: "Remove",
  "Gérer les comptes": "Manage accounts",
  "Gérer les leads": "Manage leads",
  "Gérer le recrutement": "Manage recruitment",
  "Lien d'invitation invalide.": "Invalid invitation link.",
  "Validation de l'invitation…": "Checking the invitation…",
  "Bienvenue dans l'équipe 🎉": "Welcome to the team 🎉",
  "Vous avez rejoint l'équipe en tant que membre (lecture seule). Un admin peut élargir vos droits.":
    "You joined the team as a member (read-only). An admin can expand your permissions.",
  "Accéder à l'espace": "Go to the workspace",
  "Invitation invalide": "Invalid invitation",
  "Invitation impossible.": "Unable to accept the invitation.",
  Retour: "Back",
  "Token manquant": "Missing token",
  "Ce lien a déjà été utilisé.": "This link has already been used.",
  "Ce lien a expiré (15 minutes).": "This link has expired (15 minutes).",
  "Vous êtes déjà propriétaire de cette équipe.": "You are already the owner of this team.",
  "member_id manquant": "member_id is missing",
  "Le propriétaire ne peut pas être modifié.": "The owner cannot be modified.",
  "Membre introuvable dans votre équipe.": "Member not found in your team.",
  "Manager : {name}": "Manager: {name}",
  "Aucun manager": "No manager",
  "Espace de travail": "Workspace",
  "Nouvel espace": "New workspace",
  "Nom de l'espace": "Workspace name",
  "Créer l'espace": "Create workspace",
  "Impossible de créer l'espace. Réessayez.": "Could not create the workspace. Try again.",
  Tableaux: "Boards",
  "Nouveau tableau": "New board",
  Renommer: "Rename",
  Supprimer: "Delete",
  "Aucun tableau dans cet espace.": "No board in this workspace.",
  "Renommer le tableau": "Rename board",
  "Nom du tableau": "Board name",
  "Supprimer le tableau ?": "Delete this board?",
  "« {name} », ses catégories, sous-catégories et comptes seront définitivement supprimés.":
    "“{name}”, its categories, subcategories and accounts will be permanently deleted.",
  Annuler: "Cancel",
  "L'opération a échoué. Réessayez.": "The operation failed. Try again.",
  "Espace principal": "Main workspace",
  "Tableau principal": "Main board",
  "Sélectionnez un tableau pour accéder à ses comptes.": "Select a board to access its accounts.",
  "Aucun tableau dans cet espace. Utilisez le + à côté de « Tableaux » pour en créer un.":
    "No board in this workspace. Use the + next to “Boards” to create one.",
  "Supprimer l'espace": "Delete workspace",
  "Créez une catégorie (ex. « iPhone 1 »), puis ses sous-catégories « TikTok » et « Instagram » pour y ajouter vos comptes.":
    "Create a category (e.g. “iPhone 1”), then its “TikTok” and “Instagram” subcategories to add your accounts.",
  "Ajouter un groupe": "Add a group",
  "Nouvelle catégorie": "New category",
  "Nouvelle sous-catégorie": "New subcategory",
  "ex. iPhone 1": "e.g. iPhone 1",
  "ex. TikTok, Instagram": "e.g. TikTok, Instagram",
  "Impossible de créer la catégorie. Réessayez.": "Could not create the category. Try again.",
  "Toutes les couleurs sont déjà utilisées.": "All colors are already used.",
  "Cliquer pour renommer": "Click to rename",
  "Renommage impossible. Réessayez.": "Could not rename. Try again.",
  "1 catégorie": "1 category",
  "{n} catégories": "{n} categories",
  "1 compte": "1 account",
  "{n} comptes": "{n} accounts",
  "Créer une sous-catégorie": "Create a subcategory",
  "Êtes-vous sûr de vouloir supprimer ? « {name} » et tout son contenu seront supprimés.":
    "Are you sure you want to delete? “{name}” and all its content will be deleted.",
  Non: "No",
  Oui: "Yes",
  "Créer une catégorie": "Create a category",
  Déplacer: "Move",
  "« {handle} » sera supprimé.": "“{handle}” will be deleted.",
  "Ajouté le {date}": "Added on {date}",
  "Aucun compte.": "No account.",
  "+ Ajouter un compte": "+ Add an account",
  "Nom du compte": "Account name",
  "Le nom ne peut pas être vide.": "The name cannot be empty.",
  "Une colonne porte déjà ce nom.": "A column already has this name.",
  Lien: "Link",
  Texte: "Text",
  Statut: "Status",
  "Vous pourrez configurer ses statuts depuis une cellule.": "You will be able to configure its statuses from a cell.",
  "Le type détermine l'éditeur utilisé dans chaque cellule.": "The type determines the editor used in each cell.",
  "Nom de la colonne": "Column name",
  "Impossible d'ajouter la colonne. Réessayez.": "Could not add the column. Try again.",
  Compte: "Account",
  Catégories: "Categories",
  "https://": "https://",
  "Écrire ou coller un lien": "Type or paste a link",
  "Texte à afficher": "Text to display",
  "Saisissez un lien HTTP ou HTTPS valide.": "Enter a valid HTTP or HTTPS link.",
  Notes: "Notes",
  "Ajouter une note…": "Add a note…",
  "Aucun statut disponible.": "No status available.",
  "Sans statut": "No status",
  "Modifier les statuts": "Edit statuses",
  "Options partagées pour cette colonne dans tous les espaces de travail de l'équipe.":
    "Options shared for this column across every workspace in the team.",
  "Ajouter un statut": "Add a status",
  "Chaque statut doit avoir un nom unique et non vide.": "Each status must have a unique, non-empty name.",
  Demandé: "Asked",
  Coupé: "Cut",
  Terminé: "Done",
  "CTA non effectué": "CTA Not Done",
  "CTA effectué - Privé": "CTA Done - Private",
  Banni: "Banned",
  "Enregistrement impossible.": "Could not save.",
  Replier: "Collapse",
  Déplier: "Expand",
  Manager: "Manager",
  "Supprimer cette colonne ?": "Delete this column?",
  "Rechercher un compte ou une catégorie": "Search an account or a category",
  Masquer: "Hide",
  Groupes: "Groups",
  Tags: "Tags",
  Managers: "Managers",
  "Sans manager": "No manager",
  "1 compte sélectionné": "1 account selected",
  "{n} comptes sélectionnés": "{n} accounts selected",
  Activité: "Activity",
  "Activité — {name}": "Activity — {name}",
  Fichiers: "Files",
  Événements: "Events",
  "Le fichier dépasse 10 Mo.": "The file exceeds 10 MB.",
  "Aucun élément.": "No item.",
  Ajouter: "Add",
  Ouvrir: "Open",
  "Fichier introuvable": "File not found",
  "activity_id requis": "activity_id is required",
  "Lien expiré": "Link expired",
  "Catégorie « {name} » ajoutée": "Category “{name}” added",
  "Catégorie « {name} » modifiée": "Category “{name}” updated",
  "Catégorie « {name} » déplacée": "Category “{name}” moved",
  "Catégorie « {name} » et son contenu supprimés": "Category “{name}” and its content deleted",
  "Compte {name} ajouté": "Account {name} added",
  "Compte {name} modifié": "Account {name} updated",
  "Compte {name} supprimé": "Account {name} deleted",
  "1 compte supprimé": "1 account deleted",
  "{n} comptes supprimés": "{n} accounts deleted",
  "Colonne « {from} » renommée en « {to} »": "Column “{from}” renamed to “{to}”",
  "Couleur du tag « {name} » modifiée pour {n} comptes": "Tag “{name}” color changed for {n} accounts",
};

const ERROR_ALIAS: Record<string, string> = {
  Unauthorized: "Veuillez vous reconnecter",
  Forbidden: "Vous n'avez pas accès à cette action",
};

export function translate(lang: Lang, text: string, vars?: Record<string, string | number>): string {
  const source = ERROR_ALIAS[text] || text;
  let out = lang === "en" ? (en[source] ?? source) : source;
  if (vars) {
    for (const [key, value] of Object.entries(vars)) {
      out = out.replaceAll(`{${key}}`, String(value));
    }
  }
  return out;
}

export function planLabel(plan: string | null | undefined): string {
  if (plan === "starter") return "Starter";
  if (plan === "pro") return "Pro";
  if (plan === "enterprise") return "Entreprise";
  return "Gratuit";
}

const FR_MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDateTime(value: string | Date, lang: Lang): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  if (lang === "fr") {
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${d.getDate()} ${FR_MONTHS[d.getMonth()]} ${d.getFullYear()} à ${hh}:${mm}`;
  }
  let h = d.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${EN_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} at ${h}:${mm} ${ampm}`;
}

export function formatDayMonth(value: string | Date, lang: Lang): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  if (lang === "fr") return `${d.getDate()} ${FR_MONTHS[d.getMonth()]}`;
  return `${EN_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function browserLang(): Lang {
  if (typeof navigator === "undefined") return "fr";
  return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
}
