/* ════════════════════════════════════════════════════════════════════
   WEBSITE ADMIN — SHARED CORE
   Used by every admin page (News & Media, Publications, Teaching, …).

   It provides: the lock screen and access key, the English/Spanish
   interface, reading and saving index.html through the GitHub API (one
   commit per change), the lists between <!-- NAME:START/END --> markers,
   add / edit / delete / undo, previews, the result box with live check,
   and drafts.

   A section page only describes what is specific to it (its form, how its
   cards look, how to read them back) and calls Admin.start(section).
   See /admin/README.md for how to add a new section.
   ════════════════════════════════════════════════════════════════════ */
(function () {
    'use strict';

    // ══════════════════ SETTINGS ══════════════════
    const REPO = { owner: 'ValentinaACortesUrra', name: 'website_vale', branch: 'main', file: 'index.html' };
    const SECTIONS = [   // the section switch at the top of every admin page
        { id: 'news', href: './', key: 'nav.news' },
        { id: 'pubs', href: 'publications.html', key: 'nav.pubs' },
        { id: 'teaching', href: 'teaching.html', key: 'nav.teaching' },
        { id: 'awards', href: 'awards.html', key: 'nav.awards' },
        { id: 'leadership', href: 'leadership.html', key: 'nav.leadership' },
        { id: 'cv', href: 'cv.html', key: 'nav.cv' },
    ];
    const TOKEN_KEY = 'vale-admin-token';
    const LANG_KEY = 'vale-admin-lang';
    const API = `https://api.github.com/repos/${REPO.owner}/${REPO.name}`;
    const RAW = 'application/vnd.github.raw+json';

    // ══════════════════ SMALL HELPERS ══════════════════
    function escapeHtml(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    const oneLine = s => String(s || '').replace(/\s+/g, ' ').trim();
    const stripDot = s => oneLine(s).replace(/\.$/, '').trim();
    const normNl = s => String(s).replace(/\r\n/g, '\n');
    function slugify(s, max = 40) {
        return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
            .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '');
    }
    function parseUrl(s) {
        try { const u = new URL(String(s || '').trim()); return (u.protocol === 'https:' || u.protocol === 'http:') ? u : null; }
        catch { return null; }
    }
    function isValidIsoDate(iso) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
        if (!m) return false;
        const d = new Date(+m[1], +m[2] - 1, +m[3]);
        return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3];
    }
    const isoToDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
    const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
    const isFutureDate = iso => isValidIsoDate(iso) && isoToDate(iso) > today0();
    function addDays(iso, n) {
        const d = isoToDate(iso); d.setDate(d.getDate() + n);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const formatDateEn = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS_EN[m - 1]} ${y}`; };
    function parseTags(s) {
        const seen = new Set();
        return String(s || '').split(',').map(x => oneLine(x).replace(/^#+/, ''))
            .filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
    }
    function parseHtmlElement(html) {
        const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
        return doc.body.firstElementChild;
    }
    // What a card *contains* (text and links), ignoring markup details and date-dependent labels.
    function cardSignature(html) {
        const el = parseHtmlElement(html);
        if (!el) return '';
        el.querySelectorAll('[data-switch-on]').forEach(e => e.replaceWith('Presented at:'));
        el.querySelectorAll('.upcoming-label').forEach(e => e.remove());
        const links = [...el.querySelectorAll('a, iframe, img')].map(a => a.getAttribute('href') || a.getAttribute('src')).sort().join(' ');
        return links + '|' + (el.textContent || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '');
    }
    function uniquePath(path, existing) {
        if (!existing.has(path)) return path;
        const dot = path.lastIndexOf('.');
        for (let i = 2; ; i++) { const p = `${path.slice(0, dot)}-${i}${path.slice(dot)}`; if (!existing.has(p)) return p; }
    }
    function blobToBase64(blob) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result).split(',')[1]);
            r.onerror = () => reject(new Error('could not read the file'));
            r.readAsDataURL(blob);
        });
    }

    // ══════════════════ INTERFACE TEXTS ══════════════════
    // Shared texts. Each section adds its own (and may override these).
    const CORE_I18N = {
        en: {
            eyebrow: 'Website admin',
            'nav.aria': 'Sections',
            'nav.news': 'News & Media',
            'nav.pubs': 'Publications & presentations',
            'nav.teaching': 'Teaching',
            'nav.awards': 'Awards & grants',
            'nav.leadership': 'Education & leadership',
            'nav.cv': 'CV',
            'tab.add': 'Add new item',
            'tab.manage': 'Edit or delete',
            'lock.title': 'Enter the access key',
            'lock.intro': 'This page is only for the people who maintain this website. Enter the access key to continue.',
            'lock.button': 'Continue',
            'token.label': 'Access key',
            'token.hint': 'The key that allows this page to update the website. Keep it private: anyone who has it can change the website.',
            'token.remember': 'Remember the key on this computer',
            'token.checking': 'Checking the access key…',
            'token.empty': 'Enter the access key first.',
            'token.ok': '✓ Connected to the website.',
            signOut: 'Sign out',
            step1: '1. What are you adding?',
            step2: '2. Details',
            step3: '3. Publish',
            typeAria: 'Type of item',
            optional: '(optional)',
            englishNote: '',
            clear: 'Clear the form and start over',
            'clear.confirm': 'Clear the whole form and start over?',
            preview: 'Preview',
            'preview.empty': 'The card will appear here once you\'ve chosen a type and filled in the date.',
            'preview.title': 'Title',
            'check.start': 'Choose what you\'re adding to get started.',
            'check.missing': 'Still needed:',
            'check.done': '✓ Everything is filled in. Check the preview to see if it looks right.',
            'miss.type': 'Choose what you are adding',
            'warn.lossy': 'This item contains formatting or parts that this form can\'t edit. If you save, it will look exactly like the preview, so those parts will be gone.',
            'code.summary': 'Show the HTML code (for the site maintainer)',
            'code.copy': 'Copy code',
            'code.copied': ' Copied.',
            'code.copyFailed': ' Copying didn\'t work; select the code and copy it by hand.',
            'pos.heading': 'Where it goes',
            'pos.first': '{list}: it will be the first item.',
            'pos.top': '{list}: at the top, above the item from {next}.',
            'pos.bottom': '{list}: at the bottom, below the item from {prev}.',
            'pos.middle': '{list}: item {n} of {total}, between the items from {prev} and {next}.',
            publish: 'Publish to website',
            save: 'Save changes',
            'reason.published': 'This item has been published. Use “Add another item” to start a new one.',
            'reason.incomplete': 'Fill in everything in the form first (see the list at the top of the preview).',
            'reason.unchanged': 'No unsaved changes.',
            'reason.ready': 'Ready. After publishing, the website updates within a minute or two.',
            'step.reading': 'Reading the current website…',
            'step.upload': 'Uploading the image…',
            'step.saving': 'Saving the changes…',
            'step.undoing': 'Undoing…',
            'step.retry': 'The website was changed by someone else at the same moment. Trying again…',
            'dup.confirm': 'A similar item is already listed under {list}. Do you want to add it anyway?',
            cancelled: 'Cancelled. Nothing on the website was changed.',
            'done.title': '✓ Published!',
            'done.saved': '✓ Saved!',
            'done.deleted': '✓ Deleted.',
            'done.undone': '✓ Undone.',
            'done.text': 'The website usually updates within a minute or two.',
            'done.waiting': 'Waiting for the website to update…',
            'done.updated': '✓ The website has been updated. ',
            'done.viewSite': 'View on the website',
            'done.slow': 'The website is taking longer than usual to update. The change is saved, so just check again in a few minutes.',
            'done.github': 'View the change on GitHub',
            'done.githubNote': '(for the site maintainer)',
            undo: 'Undo',
            addAnother: 'Add another item',
            backToList: 'Back to the list',
            'manage.title': 'Existing items',
            'manage.reload': 'Reload the list',
            'manage.loading': 'Loading…',
            'manage.empty': 'No items yet.',
            'manage.edit': 'Edit',
            'manage.delete': 'Delete',
            'manage.untitled': '(no title)',
            'manage.noImage': 'No image',
            'del.question': 'Delete this item from the website?',
            'del.note': 'You can undo this right afterwards.',
            'del.alsoPartner': 'Also delete it from {list}',
            'del.yes': 'Yes, delete it',
            'del.cancel': 'Cancel',
            'edit.banner': 'You are editing an existing item:',
            'edit.cancel': 'Stop editing',
            'edit.leaveConfirm': 'Stop editing? Changes you made to this item will not be saved.',
            'err.nothingChanged': ' Nothing on the website was changed.',
            'err.markers': 'The website file has been changed in a way this page doesn\'t recognise (the markers around “{list}” are missing or duplicated). Please ask the site maintainer to check.',
            'err.unexpected': 'Something unexpected went wrong ({detail}).',
            'err.network': 'This page couldn\'t reach GitHub. Check your internet connection. If you\'re on a work or university network, it may be blocking GitHub; try another network.',
            'err.401': 'The access key isn\'t valid or has expired. Please ask the site maintainer for a new one.',
            'err.rate': 'GitHub is temporarily limiting requests. Please wait a few minutes and try again.',
            'err.403': 'The access key isn\'t allowed to change the website. It needs the permission “Contents: Read and write”. Please ask the site maintainer.',
            'err.404': 'The access key can\'t see the website\'s repository. It must be created for {repo}. Please ask the site maintainer.',
            'err.422': 'The website was being changed by someone else at the same moment, and trying again didn\'t help. Please wait a minute and try again.',
            'err.5xx': 'GitHub is having problems right now. Please try again in a few minutes.',
            'err.other': 'GitHub refused the change ({detail}).',
            'err.conflict': 'This item was changed or removed by someone else after you opened it. The list has been refreshed; please open the item again.',
            'err.undoConflict': 'This item has been changed since, so the change can\'t be undone automatically. Please ask the site maintainer.',
            'err.nothing': 'Nothing was changed, so there is nothing to save.',
            months: 'January February March April May June July August September October November December',
            dateFormat: '{d} {month} {y}',
        },
        es: {
            eyebrow: 'Administración del sitio',
            'nav.aria': 'Secciones',
            'nav.news': 'News & Media',
            'nav.pubs': 'Publicaciones y presentaciones',
            'nav.teaching': 'Docencia',
            'nav.awards': 'Premios y becas',
            'nav.leadership': 'Formación y liderazgo',
            'nav.cv': 'CV',
            'tab.add': 'Agregar ítem nuevo',
            'tab.manage': 'Editar o eliminar',
            'lock.title': 'Ingresa la clave de acceso',
            'lock.intro': 'Esta página es solo para quienes mantienen este sitio web. Ingresa la clave de acceso para continuar.',
            'lock.button': 'Continuar',
            'token.label': 'Clave de acceso',
            'token.hint': 'La clave que permite a esta página actualizar el sitio web. Mantenla en privado: cualquiera que la tenga puede cambiar el sitio.',
            'token.remember': 'Recordar la clave en este computador',
            'token.checking': 'Comprobando la clave de acceso…',
            'token.empty': 'Primero ingresa la clave de acceso.',
            'token.ok': '✓ Conectada al sitio web.',
            signOut: 'Cerrar sesión',
            step1: '1. ¿Qué vas a agregar?',
            step2: '2. Detalles',
            step3: '3. Publicar',
            typeAria: 'Tipo de ítem',
            optional: '(opcional)',
            englishNote: 'Importante: el sitio web está en inglés, así que escribe los textos de la tarjeta en inglés (los títulos pueden quedar en su idioma original).',
            clear: 'Borrar el formulario y empezar de nuevo',
            'clear.confirm': '¿Borrar todo el formulario y empezar de nuevo?',
            preview: 'Vista previa',
            'preview.empty': 'La tarjeta aparecerá aquí cuando hayas elegido un tipo y completado la fecha.',
            'preview.title': 'Título',
            'check.start': 'Elige qué vas a agregar para empezar.',
            'check.missing': 'Falta completar:',
            'check.done': '✓ Todo está completo. Revisa la vista previa para ver si se ve bien.',
            'miss.type': 'Elegir qué vas a agregar',
            'warn.lossy': 'Este ítem tiene formato o partes que este formulario no puede editar. Si guardas, quedará exactamente como en la vista previa, así que esas partes desaparecerán.',
            'code.summary': 'Mostrar el código HTML (para quien mantiene el sitio)',
            'code.copy': 'Copiar código',
            'code.copied': ' Copiado.',
            'code.copyFailed': ' No se pudo copiar; selecciona el código y cópialo a mano.',
            'pos.heading': 'Dónde aparecerá',
            'pos.first': '{list}: será el primer ítem.',
            'pos.top': '{list}: arriba de todo, sobre el ítem de {next}.',
            'pos.bottom': '{list}: al final, debajo del ítem de {prev}.',
            'pos.middle': '{list}: ítem {n} de {total}, entre los ítems de {prev} y de {next}.',
            publish: 'Publicar en el sitio web',
            save: 'Guardar cambios',
            'reason.published': 'Este ítem ya se publicó. Usa “Agregar otro ítem” para empezar uno nuevo.',
            'reason.incomplete': 'Primero completa todo el formulario (ve la lista arriba de la vista previa).',
            'reason.unchanged': 'No hay cambios sin guardar.',
            'reason.ready': 'Listo. Después de publicar, el sitio web se actualiza en uno o dos minutos.',
            'step.reading': 'Leyendo el sitio web actual…',
            'step.upload': 'Subiendo la imagen…',
            'step.saving': 'Guardando los cambios…',
            'step.undoing': 'Deshaciendo…',
            'step.retry': 'Otra persona cambió el sitio web en ese mismo momento. Intentando de nuevo…',
            'dup.confirm': 'Ya hay un ítem parecido en {list}. ¿Quieres agregarlo de todos modos?',
            cancelled: 'Cancelado. No se cambió nada en el sitio web.',
            'done.title': '✓ ¡Publicado!',
            'done.saved': '✓ ¡Guardado!',
            'done.deleted': '✓ Eliminado.',
            'done.undone': '✓ Deshecho.',
            'done.text': 'El sitio web normalmente se actualiza en uno o dos minutos.',
            'done.waiting': 'Esperando a que se actualice el sitio web…',
            'done.updated': '✓ El sitio web ya se actualizó. ',
            'done.viewSite': 'Ver en el sitio web',
            'done.slow': 'El sitio web está tardando más de lo normal en actualizarse. El cambio está guardado, así que vuelve a revisar en unos minutos.',
            'done.github': 'Ver el cambio en GitHub',
            'done.githubNote': '(para quien mantiene el sitio)',
            undo: 'Deshacer',
            addAnother: 'Agregar otro ítem',
            backToList: 'Volver a la lista',
            'manage.title': 'Ítems existentes',
            'manage.reload': 'Actualizar la lista',
            'manage.loading': 'Cargando…',
            'manage.empty': 'Todavía no hay ítems.',
            'manage.edit': 'Editar',
            'manage.delete': 'Eliminar',
            'manage.untitled': '(sin título)',
            'manage.noImage': 'Sin imagen',
            'del.question': '¿Eliminar este ítem del sitio web?',
            'del.note': 'Puedes deshacerlo justo después.',
            'del.alsoPartner': 'Eliminarlo también de {list}',
            'del.yes': 'Sí, eliminarlo',
            'del.cancel': 'Cancelar',
            'edit.banner': 'Estás editando un ítem existente:',
            'edit.cancel': 'Dejar de editar',
            'edit.leaveConfirm': '¿Dejar de editar? Los cambios que hiciste en este ítem no se guardarán.',
            'err.nothingChanged': ' No se cambió nada en el sitio web.',
            'err.markers': 'El archivo del sitio web fue modificado de una forma que esta página no reconoce (faltan los marcadores de “{list}” o están duplicados). Pídele a quien mantiene el sitio que lo revise.',
            'err.unexpected': 'Ocurrió un error inesperado ({detail}).',
            'err.network': 'Esta página no pudo conectarse con GitHub. Revisa tu conexión a internet. Si estás en una red del trabajo o de la universidad, puede que esté bloqueando GitHub; prueba con otra red.',
            'err.401': 'La clave de acceso no es válida o ya expiró. Pídele una nueva a quien mantiene el sitio.',
            'err.rate': 'GitHub está limitando las solicitudes temporalmente. Espera unos minutos e inténtalo de nuevo.',
            'err.403': 'La clave de acceso no tiene permiso para cambiar el sitio web. Necesita el permiso “Contents: Read and write”. Pídeselo a quien mantiene el sitio.',
            'err.404': 'La clave de acceso no puede ver el repositorio del sitio web. Debe crearse para {repo}. Pídeselo a quien mantiene el sitio.',
            'err.422': 'Otra persona estaba cambiando el sitio web en ese mismo momento, y volver a intentarlo no funcionó. Espera un minuto e inténtalo de nuevo.',
            'err.5xx': 'GitHub tiene problemas en este momento. Inténtalo de nuevo en unos minutos.',
            'err.other': 'GitHub rechazó el cambio ({detail}).',
            'err.conflict': 'Otra persona cambió o eliminó este ítem después de que lo abriste. La lista se actualizó; por favor abre el ítem de nuevo.',
            'err.undoConflict': 'Este ítem cambió desde entonces, así que el cambio no se puede deshacer automáticamente. Pídeselo a quien mantiene el sitio.',
            'err.nothing': 'No se cambió nada, así que no hay nada que guardar.',
            months: 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre',
            dateFormat: '{d} de {month} de {y}',
        },
    };

    let I18N = CORE_I18N;
    let lang = (() => {
        try { const s = localStorage.getItem(LANG_KEY); if (s === 'en' || s === 'es') return s; } catch { }
        return /^es\b/i.test(navigator.language || '') ? 'es' : 'en';
    })();
    function t(key, params = {}) {
        const s = I18N[lang][key] ?? I18N.en[key] ?? key;
        return s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? params[k] : m));
    }
    function formatDateUi(iso) {
        const [y, m, d] = iso.split('-').map(Number);
        return t('dateFormat', { d, month: t('months').split(' ')[m - 1], y });
    }

    // ══════════════════ LISTS IN index.html ══════════════════
    // Each list sits between <!-- NAME:START …--> and <!-- NAME:END -->. Items are the
    // top-level elements in between. Every list has a sort key (newest first).
    let LISTS = {};   // { key: { marker, sortKey(html) → string, label } }  — filled by the section

    class MarkerError extends Error { }
    class ConflictError extends Error { }
    class NothingChangedError extends Error { }

    function locateItems(html, list) {
        const name = LISTS[list].marker;
        const S = `<!-- ${name}:START`, E = `<!-- ${name}:END -->`;
        const s = html.indexOf(S), e = html.indexOf(E);
        if (s < 0 || e < 0 || e < s || html.indexOf(S, s + 1) >= 0 || html.indexOf(E, e + 1) >= 0) throw new MarkerError(list);
        const regionStart = html.indexOf('-->', s) + 3;
        if (regionStart < 3 || regionStart > e) throw new MarkerError(list);
        const re = /<!--[\s\S]*?-->|<(?:div|article|section|figure|li)\b[^>]*>|<\/(?:div|article|section|figure|li)\s*>/gi;
        re.lastIndex = regionStart;
        const items = [];
        let depth = 0, start = -1, m;
        while ((m = re.exec(html)) && m.index < e) {
            if (m[0].startsWith('<!--')) continue;
            if (m[0][1] !== '/') { if (depth === 0) start = m.index; depth++; }
            else if (depth > 0 && --depth === 0) {
                const h = html.slice(start, re.lastIndex);
                items.push({
                    start, html: h, key: LISTS[list].sortKey(h) || null,
                    pair: (/data-pair="([^"]+)"/.exec(h.slice(0, h.indexOf('>'))) || [])[1] || null
                });
            }
        }
        if (depth !== 0) throw new MarkerError(list);
        return { items, endMarker: e };
    }

    function findItem(html, list, itemHtml) {
        const want = normNl(itemHtml).trim();
        return locateItems(html, list).items.find(i => normNl(i.html) === want) || null;
    }
    const lineStartIn = (html, pos) => html.lastIndexOf('\n', pos - 1) + 1;

    // New items go above the first item with the same or an older sort key.
    function findInsertion(html, list, key) {
        const { items, endMarker } = locateItems(html, list);
        let index = items.findIndex(i => i.key && i.key <= key);
        if (index < 0) index = items.length;
        return {
            at: index < items.length ? lineStartIn(html, items[index].start) : lineStartIn(html, endMarker), index,
            total: items.length + 1, prev: index > 0 ? items[index - 1] : null, next: index < items.length ? items[index] : null
        };
    }
    // How cards in this list are separated: with a blank line or not (copied for new cards).
    function listSeparator(html, list) {
        const { items } = locateItems(html, list);
        if (items.length < 2) return '\n\n';
        return /\n[ \t]*\r?\n/.test(html.slice(items[0].start + items[0].html.length, items[1].start)) ? '\n\n' : '\n';
    }
    function insertAt(html, at, itemHtml, sep) {
        const nl = html.includes('\r\n') ? '\r\n' : '\n';
        return html.slice(0, at) + (itemHtml + sep).replace(/\r?\n/g, nl) + html.slice(at);
    }
    function insertItemAt(html, list, itemHtml, index, sep) {
        sep = sep || listSeparator(html, list);
        const { items, endMarker } = locateItems(html, list);
        return insertAt(html, index < items.length ? lineStartIn(html, items[index].start) : lineStartIn(html, endMarker), itemHtml, sep);
    }
    // Removes a card plus the whitespace up to the next card (or the end marker), remembering it exactly.
    function removeItemText(html, item, list) {
        const s = lineStartIn(html, item.start), end = item.start + item.html.length;
        const { items, endMarker } = locateItems(html, list);
        const idx = items.findIndex(x => x.start === item.start);
        let next = idx + 1 < items.length ? lineStartIn(html, items[idx + 1].start) : lineStartIn(html, endMarker);
        if (/\S/.test(html.slice(end, next))) { const m = /^[ \t]*\r?\n/.exec(html.slice(end)); next = end + (m ? m[0].length : 0); }
        return { html: html.slice(0, s) + html.slice(next), indent: html.slice(s, item.start), sep: html.slice(end, next), index: idx };
    }

    // A change: { remove: [{list, html}], insert: [{list, html, key, index?, sep?}],
    //             files: [{path, sha | null, onlyIfUnused}], message }
    // Edits keep their place (unless the sort key changes); applying a change also yields its exact opposite (undo).
    function applyChange(html, treeMap, op) {
        let out = html;
        const removed = [], inserted = [], freed = [];
        for (const r of op.remove) {
            const it = findItem(out, r.list, r.html);
            if (!it) throw new ConflictError(op.isUndo ? 'undo' : 'item');
            const res = removeItemText(out, it, r.list);
            removed.push({ list: r.list, html: res.indent + it.html, key: it.key, index: res.index, sep: res.sep });
            freed.push({ list: r.list, key: it.key, index: res.index, sep: res.sep });
            out = res.html;
        }
        for (const ins of op.insert) {
            let index = Number.isInteger(ins.index) ? ins.index : null, sep = ins.sep || null;
            if (index === null) {
                const slot = freed.findIndex(f => f.list === ins.list && f.key === ins.key);
                if (slot >= 0) { index = freed[slot].index; sep = freed[slot].sep; freed.splice(slot, 1); }
            }
            if (index !== null) out = insertItemAt(out, ins.list, ins.html, index, sep);
            else { const p = findInsertion(out, ins.list, ins.key); out = insertAt(out, p.at, ins.html, sep || listSeparator(out, ins.list)); }
            inserted.push({ list: ins.list, html: normNl(ins.html).trim() });
        }
        const files = [], undoFiles = [];
        for (const f of op.files || []) {
            if (f.sha === null && f.onlyIfUnused && out.includes(f.path)) continue;   // still used elsewhere: keep
            const before = treeMap.has(f.path) ? treeMap.get(f.path) : null;
            if (before === f.sha) continue;
            files.push({ path: f.path, sha: f.sha });
            undoFiles.push({ path: f.path, sha: before });
        }
        if (normNl(out) === normNl(html) && !files.length) throw new NothingChangedError();
        return {
            html: out, files,
            inserted: inserted.map(i => i.html), removed: removed.map(r => normNl(r.html).trim()),
            undo: {
                remove: inserted, insert: removed.slice().reverse(), files: undoFiles, isUndo: true,
                message: `Undo: ${op.message.split('\n')[0]}\n\nUndone via the website admin page.`
            },
        };
    }

    // ══════════════════ GITHUB ══════════════════
    class GitHubError extends Error { constructor(status, message) { super(message); this.status = status; } }

    async function gh(token, method, path, body, accept) {
        let res;
        try {
            res = await fetch(API + path, {
                method, cache: 'no-store',
                headers: {
                    'Authorization': `Bearer ${token}`, 'Accept': accept || 'application/vnd.github+json',
                    ...(body ? { 'Content-Type': 'application/json' } : {})
                },
                body: body ? JSON.stringify(body) : undefined,
            });
        } catch { throw new GitHubError(0, 'network'); }
        if (!res.ok) { let msg = ''; try { msg = (await res.json()).message || ''; } catch { } throw new GitHubError(res.status, msg); }
        if (accept === RAW) return res.text();
        return res.status === 204 ? null : res.json();
    }

    function friendlyError(err, withSuffix = true) {
        const suffix = withSuffix ? t('err.nothingChanged') : '';
        if (err instanceof MarkerError) return t('err.markers', { list: LISTS[err.message] ? t(LISTS[err.message].label) : err.message }) + suffix;
        if (err instanceof ConflictError) return t(err.message === 'undo' ? 'err.undoConflict' : 'err.conflict') + suffix;
        if (err instanceof NothingChangedError) return t('err.nothing');
        if (err && err.userKey) return t(err.userKey);
        if (!(err instanceof GitHubError)) return t('err.unexpected', { detail: err && err.message ? err.message : String(err) }) + suffix;
        const m = (err.message || '').toLowerCase();
        if (err.status === 0) return t('err.network') + suffix;
        if (err.status === 401) return t('err.401') + suffix;
        if (err.status === 403 && (m.includes('rate limit') || m.includes('secondary'))) return t('err.rate') + suffix;
        if (err.status === 403) return t('err.403') + suffix;
        if (err.status === 404) return t('err.404', { repo: `${REPO.owner}/${REPO.name}` }) + suffix;
        if (err.status === 422) return t('err.422') + suffix;
        if (err.status >= 500) return t('err.5xx') + suffix;
        return t('err.other', { detail: err.status + (err.message ? ': ' + err.message : '') }) + suffix;
    }

    // One change = one commit (index.html plus any files). The branch only moves at the very
    // last step, so if anything fails before that, the website is not changed at all.
    async function commitChange(token, makeOp, onStep) {
        for (let attempt = 1; attempt <= 3; attempt++) {
            onStep('step.reading');
            const ref = await gh(token, 'GET', `/git/ref/heads/${REPO.branch}`);
            const headSha = ref.object.sha;
            const head = await gh(token, 'GET', `/git/commits/${headSha}`);
            const html = await gh(token, 'GET', `/contents/${REPO.file}?ref=${headSha}`, null, RAW);
            Object.keys(LISTS).forEach(l => locateItems(html, l));   // fails early, and clearly, if markers are missing
            const all = await gh(token, 'GET', `/git/trees/${head.tree.sha}?recursive=1`);
            const treeMap = new Map((all.tree || []).filter(x => x.type === 'blob').map(x => [x.path, x.sha]));

            const op = await makeOp(html, treeMap, attempt);
            if (!op) return null;
            let change;
            try { change = applyChange(html, treeMap, op); }
            catch (err) { if (err instanceof ConflictError) err.html = html; throw err; }

            onStep(op.isUndo ? 'step.undoing' : 'step.saving');
            const blob = await gh(token, 'POST', '/git/blobs', { content: change.html, encoding: 'utf-8' });
            const tree = await gh(token, 'POST', '/git/trees', {
                base_tree: head.tree.sha,
                tree: [{ path: REPO.file, mode: '100644', type: 'blob', sha: blob.sha },
                ...change.files.map(f => ({ path: f.path, mode: '100644', type: 'blob', sha: f.sha }))]
            });
            const commit = await gh(token, 'POST', '/git/commits', { message: op.message, tree: tree.sha, parents: [headSha] });
            try {
                await gh(token, 'PATCH', `/git/refs/heads/${REPO.branch}`, { sha: commit.sha, force: false });
            } catch (err) {
                if (err instanceof GitHubError && err.status === 422 && attempt < 3) { onStep('step.retry'); continue; }
                throw err;
            }
            return { commitUrl: commit.html_url, html: change.html, change, op };
        }
    }

    // ══════════════════ PAGE SCAFFOLD ══════════════════
    const LANG_SWITCH_HTML = `
      <div class="lang-switch" role="group" aria-label="Language / Idioma">
        <button type="button" data-lang="en">English</button>
        <button type="button" data-lang="es">Español</button>
      </div>`;
    const LOCK_HTML = `      <section class="lock" id="lock">
        <div class="admin-eyebrow" data-i18n="eyebrow"></div>
        <h1 data-i18n="lock.title"></h1>
        <p class="admin-sub" data-i18n="lock.intro"></p>
        <form id="lockForm" novalidate autocomplete="off">
          <div class="form-group">
            <label for="f-token" data-i18n="token.label"></label>
            <input id="f-token" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…" />
            <span class="hint" data-i18n="token.hint"></span>
            <div class="choice-row"><label><input type="checkbox" id="f-remember" /> <span data-i18n="token.remember"></span></label></div>
            <span class="status" id="tokenStatus" hidden></span>
          </div>
          <button type="submit" class="form-submit" id="unlockBtn" data-i18n="lock.button"></button>
        </form>
      </section>
`;
    const navHtml = current => SECTIONS.map(s => `<a href="${s.href}"${s.id === current ? ' aria-current="page"' : ''} data-i18n="${s.key}"></a>`).join('\n          ');

    // The parts every admin page has. The section's own <form id="itemForm"> is moved into place.
    function buildScaffold(section) {
        const root = document.getElementById('adminRoot');
        const form = document.getElementById('itemForm');
        root.insertAdjacentHTML('afterbegin', `
${LANG_SWITCH_HTML}
${LOCK_HTML}      <div id="app" hidden>
        <nav class="section-nav" data-i18n-aria="nav.aria">
          ${navHtml(section.id)}
        </nav>
        <header class="admin-header">
          <div class="admin-eyebrow" data-i18n="eyebrow"></div>
          <h1 data-i18n="h1"></h1>
          <p class="admin-sub" data-i18n="intro"></p>
          <nav class="view-tabs" role="tablist">
            <button type="button" role="tab" data-view="add" data-i18n="tab.add"></button>
            <button type="button" role="tab" data-view="manage" data-i18n="tab.manage"></button>
          </nav>
        </header>
        <div class="admin-grid" id="addView">
          <div id="formSlot"></div>
          <section class="preview-col" data-i18n-aria="preview">
            <h2 class="step-title" data-i18n="preview"></h2>
            <div class="checklist" id="checklist"></div>
            <div id="previews"></div>
            <details class="code" id="codeDetails" hidden>
              <summary data-i18n="code.summary"></summary>
              <pre id="codeOut"></pre>
              <button type="button" class="link-btn" id="copyCode" data-i18n="code.copy"></button>
              <span class="status ok" id="copyStatus"></span>
            </details>
            <div class="publish-box" id="publishBox">
              <h2 class="step-title" data-i18n="step3"></h2>
              <div class="position-info" id="posInfo" hidden></div>
              <p class="signed-in">
                <span class="status ok" data-i18n="token.ok"></span>
                <button type="button" class="link-btn" id="signOut" data-i18n="signOut"></button>
              </p>
              <button type="button" class="form-submit" id="publishBtn" disabled></button>
              <p class="hint publish-hint" id="publishHint"></p>
              <div class="publish-log" id="publishLog" aria-live="polite" hidden></div>
              <button type="button" class="link-btn" id="afterBtn" hidden></button>
            </div>
          </section>
        </div>
        <section id="manageView" hidden>
          <h2 class="step-title" data-i18n="manage.title"></h2>
          <p class="manage-intro" data-i18n="manage.intro"></p>
          <button type="button" class="link-btn" id="reloadList" data-i18n="manage.reload"></button>
          <div class="publish-log" id="manageLog" aria-live="polite" hidden></div>
          <div id="manageList"></div>
        </section>
      </div>`);
        form.insertAdjacentHTML('afterbegin', `
      <div class="edit-banner" id="editBanner" hidden>
        <span data-i18n="edit.banner"></span> <strong id="editTitle"></strong>
        <button type="button" class="link-btn" id="cancelEdit" data-i18n="edit.cancel"></button>
      </div>`);
        form.insertAdjacentHTML('beforeend', `
      <div class="form-actions" id="formActions">
        <button type="button" class="link-btn" id="clearForm" data-i18n="clear"></button>
      </div>`);
        document.getElementById('formSlot').replaceWith(form);
        form.hidden = false;
    }

    function applyStaticTexts() {
        document.documentElement.lang = lang;
        document.title = t('docTitle');
        document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
        document.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
        document.querySelectorAll('.lang-switch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
        document.querySelectorAll('.lang-note').forEach(n => { n.hidden = !t('englishNote'); });
    }

    // ══════════════════ THE APP ══════════════════
    function start(section) {
        I18N = { en: { ...CORE_I18N.en, ...section.i18n.en }, es: { ...CORE_I18N.es, ...section.i18n.es } };
        LISTS = section.lists;
        buildScaffold(section);

        const $ = id => document.getElementById(id);
        const form = $('itemForm');
        const state = {
            view: 'add', token: '', tokenCheck: null, tokenError: null, siteHtml: null,
            editing: null,          // { originals: [{list, html}], title, lossy, initial, saved, ...section data }
            confirmDelete: null,    // { list, html }
            busy: false, published: false,
            logs: { add: null, manage: null }, lastUndo: null,
        };

        // ── Form data ──
        function readForm() {
            const fd = new FormData(form), d = {};
            for (const k of section.fields) d[k] = String(fd.get(k) || '');
            form.querySelectorAll('input[type="checkbox"][name]').forEach(c => { d[c.name] = c.checked; });
            if (section.readExtra) section.readExtra(d, form);
            return d;
        }
        function fillForm(d) {
            form.reset();
            for (const k of section.fields) {
                const el = form.elements[k];
                if (!el || d[k] === undefined) continue;
                if (el instanceof RadioNodeList) el.forEach(r => { r.checked = r.value === d[k]; });
                else if (el.type === 'checkbox') el.checked = !!d[k];
                else el.value = d[k] || '';
            }
            form.querySelectorAll('input[type="checkbox"][name]').forEach(c => { if (c.name in d) c.checked = !!d[c.name]; });
            if (section.fillExtra) section.fillExtra(d, form);
        }
        const snapshot = () => JSON.stringify(readForm());

        // Shows/hides fields by type: data-types, data-label-type, data-hint-type, data-req-type, data-opt-type
        function applyVisibility(d) {
            $('fields').hidden = !d.type;
            form.querySelectorAll('.type-option').forEach(o => o.classList.toggle('selected', o.querySelector('input').value === d.type));
            const match = (el, attr) => (el.getAttribute(attr) || '').split(' ').includes(d.type);
            form.querySelectorAll('[data-types]').forEach(el => { if (!el.hasAttribute('data-manual')) el.hidden = !match(el, 'data-types'); });
            for (const attr of ['data-label-type', 'data-hint-type', 'data-req-type', 'data-opt-type']) {
                form.querySelectorAll(`[${attr}]`).forEach(el => { el.hidden = !match(el, attr); });
            }
        }

        // ── Main render ──
        function update() {
            const d = readForm();
            if (section.beforeRender) section.beforeRender(d, ctx);
            applyVisibility(d);
            if (section.afterVisibility) section.afterVisibility(d, ctx);

            $('editBanner').hidden = !state.editing;
            if (state.editing) $('editTitle').textContent = state.editing.title || t('manage.untitled');
            $('formActions').hidden = !!state.editing;

            const v = d.type ? section.validate(d, ctx) : { missing: ['miss.type'], warnings: [] };
            const missing = v.missing, warnings = v.warnings.slice();
            if (state.editing && state.editing.lossy) warnings.push('warn.lossy');
            const cl = $('checklist');
            cl.className = 'checklist' + (d.type && !missing.length ? ' done' : '');
            cl.innerHTML = '';
            if (!d.type) cl.textContent = t('check.start');
            else if (missing.length) {
                cl.append(t('check.missing'));
                const ul = document.createElement('ul');
                missing.forEach(k => { const li = document.createElement('li'); li.textContent = t(k); ul.append(li); });
                cl.append(ul);
            } else cl.textContent = t('check.done');
            if (d.type && warnings.length) {
                const ul = document.createElement('ul'); ul.className = 'warn-list';
                warnings.forEach(k => { const li = document.createElement('li'); li.textContent = t(k); ul.append(li); });
                cl.append(ul);
            }
            if (state.editing && state.editing.note) { const p = document.createElement('p'); p.className = 'pair-note'; p.textContent = t(state.editing.note); cl.append(p); }

            // Previews
            const pv = $('previews');
            pv.innerHTML = '';
            const ready = d.type && section.canPreview(d);
            if (!ready) {
                const p = document.createElement('p'); p.className = 'preview-empty preview-surface'; p.textContent = t('preview.empty'); pv.append(p);
                $('codeDetails').hidden = true;
            } else {
                const items = section.buildItems(section.previewData ? section.previewData(d) : d, { preview: true, editing: state.editing });
                for (const item of items) {
                    if (items.length > 1 || section.alwaysLabelPreview) {
                        const label = document.createElement('div'); label.className = 'preview-label'; label.textContent = t('preview.on.' + item.list); pv.append(label);
                    }
                    const surface = document.createElement('div'); surface.className = 'preview-surface';
                    const wrap = document.createElement('div'); wrap.className = section.listClass ? section.listClass(item.list) : 'card-list';
                    wrap.innerHTML = item.html;
                    wrap.querySelectorAll('a').forEach(a => a.addEventListener('click', e => e.preventDefault()));
                    applyDateLabels(wrap);
                    surface.append(wrap); pv.append(surface);
                }
                $('codeDetails').hidden = !!missing.length;
                $('codeOut').textContent = missing.length ? '' :
                    section.buildItems(d, { editing: state.editing }).map(i => i.html).join('\n\n');
            }

            // Where it goes
            const pi = $('posInfo');
            pi.hidden = true;
            if (state.siteHtml && ready && !(state.published && !state.editing)) {
                try {
                    let html = state.siteHtml;
                    if (state.editing) for (const o of state.editing.originals) { const it = findItem(html, o.list, o.html); if (it) html = removeItemText(html, it, o.list).html; }
                    pi.innerHTML = '';
                    const h = document.createElement('strong'); h.textContent = t('pos.heading');
                    const ul = document.createElement('ul');
                    for (const item of section.buildItems(d, { editing: state.editing })) {
                        const p = findInsertion(html, item.list, item.key);
                        const name = i => (i ? section.describeKey(i.key, item.list, i.html) : '');
                        const params = { list: t(LISTS[item.list].label), n: p.index + 1, total: p.total, prev: name(p.prev), next: name(p.next) };
                        const li = document.createElement('li');
                        li.textContent = t(p.total === 1 ? 'pos.first' : p.index === 0 ? 'pos.top' : p.index === p.total - 1 ? 'pos.bottom' : 'pos.middle', params);
                        ul.append(li);
                    }
                    pi.append(h, ul); pi.hidden = false;
                } catch { /* markers missing: reported when saving */ }
            }

            // Publish button
            $('publishBtn').textContent = t(state.editing ? 'save' : 'publish');
            let reason = '';
            if (!state.editing && state.published) reason = 'reason.published';
            else if (!d.type || missing.length) reason = 'reason.incomplete';
            else if (state.editing && snapshot() === state.editing.initial) reason = 'reason.unchanged';
            $('publishBtn').disabled = !!reason || state.busy;
            $('publishHint').textContent = state.busy ? '' : t(reason || 'reason.ready');
            $('afterBtn').textContent = t(state.editing ? 'backToList' : 'addAnother');
            $('afterBtn').hidden = state.editing ? !state.editing.saved : !state.published;

            renderLogs();
            saveDraft();
        }

        // The site's date labels ("Upcoming", "To be presented at") in previews, as on the real page.
        function applyDateLabels(container) {
            const today = today0();
            container.querySelectorAll('.upcoming-label[data-upcoming-until]').forEach(el => {
                const v = el.getAttribute('data-upcoming-until');
                if (isValidIsoDate(v) && today >= isoToDate(v)) el.remove();
            });
            container.querySelectorAll('[data-switch-on]').forEach(el => {
                const v = el.getAttribute('data-switch-on');
                if (isValidIsoDate(v) && today >= isoToDate(v)) el.textContent = el.getAttribute('data-switch-text') || '';
            });
            if (section.applyPreviewLabels) section.applyPreviewLabels(container);
        }

        // ── Result boxes ──
        function renderLogs() {
            for (const view of ['add', 'manage']) {
                const el = $(view === 'add' ? 'publishLog' : 'manageLog');
                const log = state.logs[view];
                el.hidden = !log;
                if (log) { el.className = 'publish-log' + (log.kind ? ' ' + log.kind : ''); log.render(el); }
            }
        }
        const setLog = (view, kind, render) => { state.logs[view] = render ? { kind, render } : null; renderLogs(); };
        const textLog = (view, kind, fn) => setLog(view, kind, el => { el.textContent = fn(); });

        function renderResult(el, res) {
            el.innerHTML = '';
            const strong = document.createElement('strong'); strong.textContent = t(res.titleKey);
            el.append(strong, ' ' + t('done.text') + ' ');
            const status = document.createElement('span');
            if (res.live.status === 'waiting') status.textContent = t('done.waiting');
            else if (res.live.status === 'slow') status.textContent = t('done.slow');
            else if (res.live.status === 'live') {
                status.textContent = t('done.updated');
                const a = document.createElement('a'); a.href = res.anchor; a.target = '_blank'; a.rel = 'noopener'; a.textContent = t('done.viewSite');
                status.append(a);
            }
            el.append(status);
            if (res.undo && state.lastUndo === res.undo) {
                const u = document.createElement('button');
                u.type = 'button'; u.className = 'link-btn'; u.textContent = t('undo'); u.disabled = state.busy;
                u.addEventListener('click', () => runUndo(res.view));
                el.append(' ', u);
            }
            el.append(document.createElement('br'));
            const small = document.createElement('span'); small.className = 'small';
            const gl = document.createElement('a'); gl.href = res.commitUrl; gl.target = '_blank'; gl.rel = 'noopener'; gl.textContent = t('done.github');
            small.append(gl, ' ' + t('done.githubNote'));
            el.append(small);
        }

        // After saving: wait until the live website shows (or no longer shows) the changed cards.
        async function watchLive(change, live) {
            if (!/^https?:$/.test(location.protocol)) { live.status = 'unknown'; renderLogs(); return; }
            const page = new URL('../index.html', location.href).href;
            const deadline = Date.now() + 6 * 60 * 1000;
            while (Date.now() < deadline) {
                await new Promise(r => setTimeout(r, 10000));
                try {
                    const res = await fetch(`${page}?check=${Date.now()}`, { cache: 'no-store' });
                    const text = res.ok ? normNl(await res.text()) : '';
                    if (text && change.inserted.every(h => text.includes(h)) && change.removed.every(h => !text.includes(h))) {
                        live.status = 'live'; renderLogs(); return;
                    }
                } catch { /* keep trying */ }
            }
            live.status = 'slow'; renderLogs();
        }

        async function runChange(view, makeOp, titleKey) {
            if (state.busy) return null;
            state.busy = true; update(); renderManage();
            textLog(view, '', () => t('step.reading'));
            try {
                const res = await commitChange(state.token, makeOp, key => textLog(view, '', () => t(key)));
                if (!res) { textLog(view, '', () => t('cancelled')); return null; }
                state.siteHtml = res.html;
                state.lastUndo = res.change.undo;
                const result = {
                    view, titleKey, commitUrl: res.commitUrl, live: { status: 'waiting' }, undo: res.change.undo,
                    anchor: section.anchor ? section.anchor(res.op) : '../'
                };
                setLog(view, 'ok', el => renderResult(el, result));
                watchLive(res.change, result.live);
                return res;
            } catch (err) {
                console.error(err);
                if (err instanceof ConflictError && err.html) state.siteHtml = err.html;
                textLog(view, 'err', () => friendlyError(err));
                return null;
            } finally {
                state.busy = false; update(); renderManage();
            }
        }

        async function runUndo(view) {
            const undo = state.lastUndo;
            if (!undo) return;
            if (state.editing) { stopEdit(false); setView('manage'); view = 'manage'; }
            const res = await runChange(view, async () => undo, 'done.undone');
            if (res) state.lastUndo = null;
            renderLogs();
        }

        // Uploads a file once (also when a commit is retried). Returns { path, sha }.
        function uploader(blob, wantedPath, onStep) {
            const cache = { path: null, sha: null };
            return async treeMap => {
                if (!cache.sha) {
                    cache.path = uniquePath(wantedPath, new Set(treeMap.keys()));
                    onStep('step.upload');
                    cache.sha = (await gh(state.token, 'POST', '/git/blobs', { content: await blobToBase64(blob), encoding: 'base64' })).sha;
                }
                return cache;
            };
        }

        // ── Drafts (new items only) ──
        const draftKey = section.draftKey;
        function saveDraft() {
            if (state.published || state.editing) return;
            try { localStorage.setItem(draftKey, JSON.stringify(readForm())); } catch { }
        }
        function loadDraft() {
            try { const d = JSON.parse(localStorage.getItem(draftKey) || 'null'); if (d) { fillForm(d); if (section.afterDraftLoad) section.afterDraftLoad(d); } } catch { }
        }
        function clearDraft() { try { localStorage.removeItem(draftKey); } catch { } }

        // ── Views & edit mode ──
        function setView(view) {
            state.view = view;
            $('addView').hidden = view !== 'add';
            $('manageView').hidden = view !== 'manage';
            document.querySelectorAll('.view-tabs button').forEach(b =>
                b.setAttribute('aria-selected', String(b.dataset.view === (state.editing ? 'manage' : view))));
            if (view === 'manage') renderManage();
            window.scrollTo({ top: 0 });
        }

        function resetAddForm({ keepDraft }) {
            form.reset();
            state.editing = null; state.published = false; state.logs.add = null;
            if (section.onReset) section.onReset();
            if (keepDraft) loadDraft(); else clearDraft();
            update();
        }

        // Opens an existing item in the form. section.loadForEdit returns
        // { data, originals: [{list, html}], title, note?, ...anything the section needs later }
        function startEdit(list, html) {
            const loaded = section.loadForEdit(list, html, state.siteHtml);
            if (!loaded) return;
            if (section.onReset) section.onReset();
            fillForm(loaded.data);
            if (section.afterLoadForEdit) section.afterLoadForEdit(loaded);
            state.published = false; state.logs.add = null;
            const rebuilt = section.buildItems(readForm(), { editing: loaded });   // exactly what saving would produce
            const lossy = loaded.originals.some(o => {
                const r = rebuilt.find(x => x.list === o.list);
                return !r || cardSignature(r.html) !== cardSignature(o.html);
            });
            state.editing = { ...loaded, lossy, saved: false, initial: null };
            setView('add');
            update();
            state.editing.initial = snapshot();
            update();
        }

        function stopEdit(ask) {
            if (ask && state.editing && snapshot() !== state.editing.initial && !confirm(t('edit.leaveConfirm'))) return false;
            resetAddForm({ keepDraft: true });
            return true;
        }

        // ── List of existing items ──
        function renderManage() {
            const box = $('manageList');
            box.innerHTML = '';
            if (!state.siteHtml) { box.textContent = t('manage.loading'); return; }
            const lists = Object.keys(LISTS);
            for (const list of lists) {
                if (lists.length > 1) { const h = document.createElement('h3'); h.className = 'sub-title'; h.textContent = t(LISTS[list].label); box.append(h); }
                let items;
                try { items = locateItems(state.siteHtml, list).items; }
                catch (err) { const p = document.createElement('p'); p.textContent = friendlyError(err, false); box.append(p); continue; }
                const wrap = document.createElement('div'); wrap.className = 'manage-list';
                if (!items.length) { const p = document.createElement('p'); p.className = 'manage-intro'; p.textContent = t('manage.empty'); wrap.append(p); }
                for (const it of items) wrap.append(renderManageItem(list, it));
                box.append(wrap);
            }
        }

        function renderManageItem(list, it) {
            const info = section.itemInfo(list, it.html, state.siteHtml) || {};
            const item = document.createElement('div'); item.className = 'manage-item';
            const row = document.createElement('div'); row.className = 'manage-row' + (section.thumbnails ? '' : ' no-thumb');
            if (section.thumbnails) {
                let thumb;
                if (info.thumb) {
                    thumb = document.createElement('img'); thumb.src = siteUrl(info.thumb); thumb.alt = ''; thumb.loading = 'lazy';
                    thumb.addEventListener('error', () => { const ph = document.createElement('div'); ph.className = 'manage-thumb none'; ph.textContent = '…'; thumb.replaceWith(ph); }, { once: true });
                } else { thumb = document.createElement('div'); thumb.classList.add('none'); thumb.textContent = info.thumbText || t('manage.noImage'); }
                thumb.classList.add('manage-thumb');
                row.append(thumb);
            }
            const text = document.createElement('div');
            const meta = document.createElement('div'); meta.className = 'manage-meta'; meta.textContent = info.meta || '';
            const title = document.createElement('div'); title.className = 'manage-title'; title.textContent = info.title || t('manage.untitled');
            text.append(meta, title);
            if (info.badge) { const b = document.createElement('div'); b.className = 'manage-badge'; b.textContent = info.badge; text.append(b); }
            const actions = document.createElement('div'); actions.className = 'manage-actions';
            const edit = document.createElement('button');
            edit.type = 'button'; edit.className = 'btn-small'; edit.textContent = t('manage.edit'); edit.disabled = state.busy;
            edit.addEventListener('click', () => { state.confirmDelete = null; state.logs.manage = null; startEdit(list, it.html); });
            const del = document.createElement('button');
            del.type = 'button'; del.className = 'btn-small danger'; del.textContent = t('manage.delete'); del.disabled = state.busy;
            del.addEventListener('click', () => { state.confirmDelete = { list, html: it.html }; renderManage(); });
            actions.append(edit, del);
            row.append(text, actions);
            item.append(row);

            if (state.confirmDelete && state.confirmDelete.list === list && normNl(state.confirmDelete.html) === normNl(it.html)) {
                const box = document.createElement('div'); box.className = 'delete-confirm';
                const q = document.createElement('p');
                const qs = document.createElement('strong'); qs.textContent = t('del.question');
                q.append(qs, ' ' + t(section.deleteNote || 'del.note'));
                const prev = document.createElement('div');
                prev.className = section.listClass ? section.listClass(list) : 'card-list';
                prev.innerHTML = it.html;
                prev.querySelectorAll('img[src]').forEach(im => { im.src = siteUrl(im.getAttribute('src')); });
                prev.querySelectorAll('a').forEach(a => a.addEventListener('click', e => e.preventDefault()));
                applyDateLabels(prev);
                box.append(q, prev);
                let also = null;
                if (info.partner) {
                    const lab = document.createElement('label'); lab.className = 'also-row';
                    also = document.createElement('input'); also.type = 'checkbox'; also.checked = true;
                    lab.append(also, ' ' + t('del.alsoPartner', { list: t(LISTS[info.partner.list].label) }));
                    box.append(lab);
                }
                const yes = document.createElement('button');
                yes.type = 'button'; yes.className = 'btn-small danger-solid'; yes.textContent = t('del.yes'); yes.disabled = state.busy;
                yes.addEventListener('click', async () => {
                    const partner = also && also.checked ? info.partner : null;
                    await runChange('manage', async () => ({
                        remove: [{ list, html: it.html }, ...(partner ? [partner] : [])],
                        insert: [],
                        files: section.filesToDelete ? section.filesToDelete(list, it.html) : [],
                        message: `Delete ${section.commitNoun}: ${oneLine(info.title)}\n\nDeleted via the website admin page.`,
                    }), 'done.deleted');
                    state.confirmDelete = null; renderManage();
                });
                const no = document.createElement('button');
                no.type = 'button'; no.className = 'btn-small'; no.textContent = t('del.cancel');
                no.addEventListener('click', () => { state.confirmDelete = null; renderManage(); });
                const btns = document.createElement('div'); btns.className = 'manage-actions'; btns.append(yes, no);
                box.append(btns);
                item.append(box);
            }
            return item;
        }

        async function reloadSite() {
            try { state.siteHtml = await gh(state.token, 'GET', `/contents/${REPO.file}?ref=${REPO.branch}`, null, RAW); }
            catch (err) { textLog('manage', 'err', () => friendlyError(err, false)); }
            renderManage(); update();
        }

        // ── Publishing a new item / saving an edit ──
        async function publishNew() {
            const d = readForm();
            const res = await runChange('add', async (html, treeMap, attempt) => {
                const op = await section.makeAddOp(d, html, treeMap, ctx);
                if (!op) return null;
                if (attempt === 1 && section.isDuplicate) {
                    for (const ins of op.insert) {
                        if (section.isDuplicate(ins, html) && !confirm(t('dup.confirm', { list: t(LISTS[ins.list].label) }))) return null;
                    }
                }
                return op;
            }, 'done.title');
            if (res) { state.published = true; clearDraft(); if (section.afterPublish) section.afterPublish(res); update(); }
        }

        async function saveEdit() {
            const d = readForm();
            const ed = state.editing;
            const res = await runChange('add', (html, treeMap) => section.makeEditOp(d, ed, html, treeMap, ctx), 'done.saved');
            if (res && state.editing === ed) {
                // Keep the item open: from now on "the original" is the saved version.
                ed.originals = res.op.insert.map((ins, i) => ({ list: ins.list, html: res.change.inserted[i] }));
                if (section.afterSaveEdit) section.afterSaveEdit(ed, res, d);
                ed.title = section.titleOf(d); ed.lossy = false; ed.saved = true;
                ed.initial = snapshot();
                update();
            }
        }

        // ── Access key / lock screen ──
        function saveToken() {
            try {
                localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY);
                if (state.token) ($('f-remember').checked ? localStorage : sessionStorage).setItem(TOKEN_KEY, state.token);
            } catch { }
        }
        function loadToken() {
            try {
                const remembered = localStorage.getItem(TOKEN_KEY);
                if (remembered) { $('f-remember').checked = true; return remembered; }
                return sessionStorage.getItem(TOKEN_KEY) || '';
            } catch { return ''; }
        }
        function setStatus(el, kind, text) { el.className = 'status' + (kind ? ' ' + kind : ''); el.textContent = text || ''; el.hidden = !text; }
        function renderLockStatus() {
            const el = $('tokenStatus');
            if (state.tokenCheck === 'checking') setStatus(el, '', t('token.checking'));
            else if (state.tokenCheck === 'empty') setStatus(el, 'err', t('token.empty'));
            else if (state.tokenCheck === 'error') setStatus(el, 'err', friendlyError(state.tokenError, false));
            else setStatus(el, '', '');
        }
        const showApp = unlocked => { $('lock').hidden = unlocked; $('app').hidden = !unlocked; };

        async function unlock(token) {
            if (!token) { state.tokenCheck = 'empty'; renderLockStatus(); return; }
            state.tokenCheck = 'checking'; renderLockStatus();
            $('unlockBtn').disabled = true;
            try {
                await gh(token, 'GET', '');
                state.siteHtml = await gh(token, 'GET', `/contents/${REPO.file}?ref=${REPO.branch}`, null, RAW);
                state.token = token; state.tokenCheck = 'ok';
                saveToken(); showApp(true); setView(state.view); update();
            } catch (err) {
                state.tokenCheck = 'error'; state.tokenError = err;
                // A wrong or expired key is not kept; a network problem keeps it so "Continue" can simply be retried.
                if (err instanceof GitHubError && err.status !== 0) { state.token = ''; saveToken(); }
                showApp(false);
            } finally { $('unlockBtn').disabled = false; renderLockStatus(); }
        }

        function signOut() {
            if (state.editing && !stopEdit(true)) return;
            state.token = ''; state.tokenCheck = null; state.siteHtml = null; state.lastUndo = null;
            state.logs = { add: null, manage: null };
            $('f-token').value = ''; $('f-remember').checked = false;
            saveToken(); showApp(false); renderLockStatus(); $('f-token').focus();
        }

        function setLang(l) {
            lang = l;
            try { localStorage.setItem(LANG_KEY, l); } catch { }
            applyStaticTexts(); renderLockStatus(); update(); renderManage();
        }

        // What sections can use.
        const siteUrl = path => (/^(https?:|data:|blob:|\/)/.test(path) ? path : '../' + path);
        const ctx = {
            t, state, update, uploader, siteUrl, formatDateUi, confirm: msg => confirm(msg),
            onStep: key => textLog('add', '', () => t(key)),
        };

        // ── Events ──
        document.querySelectorAll('.lang-switch button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
        document.querySelectorAll('.view-tabs button').forEach(b => b.addEventListener('click', () => {
            if (state.editing && !stopEdit(true)) return;
            setView(b.dataset.view);
        }));
        form.addEventListener('input', e => { if (section.onInput) section.onInput(e, ctx); if (!e.target.matches('input[type="file"]')) update(); });
        form.addEventListener('change', e => { if (!e.target.matches('input[type="file"]')) update(); });
        $('clearForm').addEventListener('click', () => {
            if (!confirm(t('clear.confirm'))) return;
            resetAddForm({ keepDraft: false }); window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        $('cancelEdit').addEventListener('click', () => { if (stopEdit(true)) setView('manage'); });
        $('afterBtn').addEventListener('click', () => {
            if (state.editing) { stopEdit(false); setView('manage'); }
            else { resetAddForm({ keepDraft: false }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
        });
        $('copyCode').addEventListener('click', async () => {
            try { await navigator.clipboard.writeText($('codeOut').textContent); $('copyStatus').textContent = t('code.copied'); }
            catch { $('copyStatus').textContent = t('code.copyFailed'); }
            setTimeout(() => { $('copyStatus').textContent = ''; }, 3000);
        });
        $('publishBtn').addEventListener('click', () => {
            const d = readForm();
            if (!d.type || section.validate(d, ctx).missing.length || state.busy || (!state.editing && state.published)) return;
            if (state.editing) saveEdit(); else publishNew();
        });
        $('reloadList').addEventListener('click', () => { state.logs.manage = null; reloadSite(); });
        $('lockForm').addEventListener('submit', e => { e.preventDefault(); unlock($('f-token').value.trim()); });
        $('f-remember').addEventListener('change', () => { if (state.tokenCheck === 'ok') saveToken(); });
        $('signOut').addEventListener('click', signOut);
        window.addEventListener('beforeunload', e => {
            if (state.busy || (state.editing && snapshot() !== state.editing.initial)) { e.preventDefault(); e.returnValue = ''; }
        });
        if (section.init) section.init(ctx);

        // ── Start: the admin part stays hidden until a working key has been confirmed by GitHub ──
        applyStaticTexts();
        loadDraft();
        update();
        const savedToken = loadToken();
        if (savedToken) { $('f-token').value = savedToken; unlock(savedToken); }
        else { showApp(false); $('f-token').focus(); }
    }

    // ══════════════════ TOOL PAGES ══════════════════
    // A page that isn't a list editor (for example the CV). It gets the same lock screen, section
    // switch and language switch; tool.render(ctx) fills #toolRoot once the key is confirmed.
    function startTool(tool) {
        I18N = { en: { ...CORE_I18N.en, ...tool.i18n.en }, es: { ...CORE_I18N.es, ...tool.i18n.es } };
        LISTS = tool.lists || {};
        const $ = id => document.getElementById(id);
        const root = $('adminRoot');
        root.insertAdjacentHTML('afterbegin', `${LANG_SWITCH_HTML}
${LOCK_HTML}
      <div id="app" hidden>
        <nav class="section-nav" data-i18n-aria="nav.aria">
          ${navHtml(tool.id)}
        </nav>
        <header class="admin-header">
          <div class="admin-eyebrow" data-i18n="eyebrow"></div>
          <h1 data-i18n="h1"></h1>
          <p class="admin-sub" data-i18n="intro"></p>
          <p class="signed-in">
            <span class="status ok" data-i18n="token.ok"></span>
            <button type="button" class="link-btn" id="signOut" data-i18n="signOut"></button>
          </p>
        </header>
      </div>`);
        $('app').append($('toolRoot'));
        $('toolRoot').hidden = false;
        const state = { token: '', tokenCheck: null, tokenError: null, siteHtml: null };
        const ctx = {
            t, state, $, gh: (...a) => gh(state.token, ...a), friendlyError, get lang() { return lang; },
            async reload() { state.siteHtml = await gh(state.token, 'GET', `/contents/${REPO.file}?ref=${REPO.branch}`, null, RAW); return state.siteHtml; },
        };
        function saveToken() {
            try {
                localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY);
                if (state.token) ($('f-remember').checked ? localStorage : sessionStorage).setItem(TOKEN_KEY, state.token);
            } catch { }
        }
        function renderLockStatus() {
            const el = $('tokenStatus');
            const set = (kind, text) => { el.className = 'status' + (kind ? ' ' + kind : ''); el.textContent = text || ''; el.hidden = !text; };
            if (state.tokenCheck === 'checking') set('', t('token.checking'));
            else if (state.tokenCheck === 'empty') set('err', t('token.empty'));
            else if (state.tokenCheck === 'error') set('err', friendlyError(state.tokenError, false));
            else set('', '');
        }
        const showApp = on => { $('lock').hidden = on; $('app').hidden = !on; };
        async function unlock(token) {
            if (!token) { state.tokenCheck = 'empty'; renderLockStatus(); return; }
            state.tokenCheck = 'checking'; renderLockStatus(); $('unlockBtn').disabled = true;
            try {
                await gh(token, 'GET', '');
                state.token = token;
                await ctx.reload();
                state.tokenCheck = 'ok'; saveToken(); showApp(true); tool.render(ctx);
            } catch (err) {
                state.tokenCheck = 'error'; state.tokenError = err;
                if (err instanceof GitHubError && err.status !== 0) { state.token = ''; saveToken(); }
                showApp(false);
            } finally { $('unlockBtn').disabled = false; renderLockStatus(); }
        }
        document.querySelectorAll('.lang-switch button').forEach(b => b.addEventListener('click', () => {
            lang = b.dataset.lang;
            try { localStorage.setItem(LANG_KEY, lang); } catch { }
            applyStaticTexts(); renderLockStatus();
            if (state.tokenCheck === 'ok' && tool.onLang) tool.onLang(ctx);
        }));
        $('lockForm').addEventListener('submit', e => { e.preventDefault(); unlock($('f-token').value.trim()); });
        $('f-remember').addEventListener('change', () => { if (state.tokenCheck === 'ok') saveToken(); });
        $('signOut').addEventListener('click', () => {
            state.token = ''; state.tokenCheck = null; state.siteHtml = null;
            $('f-token').value = ''; $('f-remember').checked = false;
            saveToken(); showApp(false); renderLockStatus();
        });
        applyStaticTexts();
        let saved = '';
        try { saved = localStorage.getItem(TOKEN_KEY) || ''; if (saved) $('f-remember').checked = true; else saved = sessionStorage.getItem(TOKEN_KEY) || ''; } catch { }
        if (saved) { $('f-token').value = saved; unlock(saved); } else showApp(false);
    }

    // Exposed for the section pages (and for tests).
    window.Admin = {
        start, startTool, t: (...a) => t(...a), escapeHtml, oneLine, stripDot, slugify, parseUrl, isValidIsoDate, isFutureDate,
        addDays, formatDateEn, formatDateUi: iso => formatDateUi(iso), parseTags, parseHtmlElement, cardSignature, normNl,
        locateItems, findItem, findInsertion, removeItemText, applyChange, setLists: l => { LISTS = l; },
        MarkerError, ConflictError, NothingChangedError, REPO,
    };
})();
