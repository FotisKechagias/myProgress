# myProgress

Προσωπική εφαρμογή αυτοβελτίωσης (PWA) για iPhone, που δουλεύει και χωρίς internet.

Διεύθυνση: https://fotiskechagias.github.io/myProgress/

## Εντολές

- `npm run dev`: τρέχει την εφαρμογή τοπικά στο http://localhost:5173/myProgress/
- `npm run build`: φτιάχνει την τελική έκδοση στον φάκελο `dist`
- `npm run preview`: δείχνει την τελική έκδοση τοπικά
- `npm run icons`: ξαναφτιάχνει τα εικονίδια από το `public/logo.svg`

Κάθε `git push` στο `main` ανεβάζει αυτόματα τη νέα έκδοση στο GitHub Pages.

## Δεδομένα

Τα δεδομένα αποθηκεύονται μόνο στη συσκευή (IndexedDB). Για ασφάλεια: Ρυθμίσεις → Εξαγωγή δεδομένων.

## Ειδοποιήσεις (`push-server/`)

Ένας μικρός server στο Cloudflare Workers ελέγχει κάθε λεπτό τι πρέπει να σταλεί. Η εφαρμογή του στέλνει μόνο
το πρόγραμμα (τι και πότε). Τα ποσά των οικονομικών δεν φεύγουν ποτέ από το κινητό: τα συμπληρώνει ο service
worker τη στιγμή που φτάνει η ειδοποίηση.

- `cd push-server && npm test`: tests (κρυπτογράφηση Web Push, πρόγραμμα, API)
- `npm run dev`: τοπικά στο http://127.0.0.1:8787 (το `/__scheduled` τρέχει τον έλεγχο του λεπτού)
- `npm run deploy`: ανέβασμα στο Cloudflare

Το ιδιωτικό κλειδί VAPID βρίσκεται στο `push-server/.dev.vars` (δεν μπαίνει στο git) και στο Cloudflare ως secret.
