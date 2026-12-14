// Norsk bokmål — the Documentation page (components/docs/). Merged into nb.js as
// `docs`. Topic ids + section order live in components/docs/docsCatalog.ts.
// Inline markup: **bold**, `Key` (a key cap), [[topic]] / [[topic#section|text]].
export default {
  page: {
    title: 'Dokumentasjon',
    eyebrow: 'Håndboken for Kith',
    back: 'Tilbake til appen',
    open: 'Dokumentasjon',
    openHint: 'Les hvordan hvert verktøy fungerer (?)',
    search: 'Søk i dokumentasjonen',
    searchPh: 'Søk — prøv «nytt navn», «angre» eller «tidslinje» …',
    home: 'Alle emner',
    homeTitle: 'Hva kan vi hjelpe deg med?',
    homeLead:
      'Alt Kith kan gjøre, forklart ett verktøy om gangen. Velg et kapittel, søk, eller høyreklikk på noe i appen og velg «Les om …».',
    youAreIn: 'Du var nettopp i',
    readAbout: 'Les om {name}',
    onThisPage: 'På denne siden',
    related: 'Relaterte emner',
    prev: 'Forrige',
    next: 'Neste',
    tryIt: 'Prøv det',
    tryItHint: 'Lukk dokumentasjonen og åpne dette verktøyet',
    advanced: 'Avansert + Labs',
    advancedHint: 'Sett Modus til Avansert og slå på Labs i topplinjen for å se dette verktøyet',
    results: '{n} treff',
    noResults: 'Ingenting passer til «{q}». Prøv et kortere ord.',
    topicCount: '{n} emner',
    minutes: '{n} min lesing',
    chapters: 'Kapitler',
    tips: 'Tips',
    keysTitle: 'Taster',
    copyLink: 'Kopier en lenke til denne delen',
    copied: 'Navnet på delen er kopiert',
    menuToggle: 'Vis innholdsfortegnelsen',
    feedback: 'Er noe uklart eller mangler? Si fra under Innstillinger → Tilbakemelding.',
    feedbackBtn: 'Send tilbakemelding'
  },
  chapters: {
    start: {
      title: 'Kom i gang',
      desc: 'Prosjekter, personer, relasjoner og det grunnleggende om å finne fram.'
    },
    views: {
      title: 'Visningene',
      desc: 'Graf, Tidslinje, Grupper, Katalog, Regneark, Kart og figurskaperen.'
    },
    insight: {
      title: 'Forstå familien din',
      desc: 'Slektskapsnavn, forbindelsesspor, tidsreiser, krøniker og mer.'
    },
    custom: {
      title: 'Gjør det til ditt',
      desc: 'Egenskaper, tagger, relasjonstyper, Stilstudio, spesialeffekter og temaer.'
    },
    account: {
      title: 'Deling og konto',
      desc: 'Utforsk fellesskapets trær, eksporter, kontoen din og innstillinger.'
    }
  },
  topics: {
    // ── Kom i gang ─────────────────────────────────────────────────────────
    welcome: {
      title: 'Velkommen til Kith',
      summary:
        'Et kart over menneskene i livet ditt, virkelige eller oppdiktede — og hvordan de henger sammen over tid.',
      sections: {
        tour: {
          title: 'En omvisning på skjermen',
          body: [
            '**Topplinjen** holder prosjektet ditt: Prosjekter-knappen (med navnet på det åpne prosjektet), **Prosjekt**-menyen, angre og gjør om, søk, eksport, programmodus og temabryterne.',
            '**Venstre felt** bytter mellom visningene — Graf, Katalog, Relasjoner, Tidslinje, Grupper, Kart — og har knappene **Legg til person** og **Stil**. **Sidepanelet til høyre** viser alle i prosjektet; dra et navn derfra og inn i en visning.',
            'Alt i midten er **arbeidsflaten**: visningen du har valgt. Alle visningene viser de samme personene, så en endring ett sted dukker opp overalt.'
          ],
          tips: [
            'Usikker på hva noe gjør? **Høyreklikk på det.** Det meste i Kith har en meny med det du kan gjøre, og mange slutter med «Les om …», som åpner riktig side i denne håndboken.'
          ]
        },
        modes: {
          title: 'Enkel, Standard og Avansert',
          body: [
            '**Modus**-velgeren i topplinjen bestemmer hvor mye av appen som vises. **Enkel** holder seg til det grunnleggende om familien, **Standard** legger til hverdagsverktøyene, og **Avansert** låser opp alt: egendefinerte relasjonstyper, finjustering og de eksperimentelle **Labs**-funksjonene (3D-oppsettet Rom og figurskaperen).',
            'Å bytte modus sletter aldri noe — det viser eller skjuler bare verktøy.'
          ]
        },
        help: {
          title: 'Få hjelp',
          body: [
            'Trykk `?` hvor som helst (utenfor et tekstfelt) for å åpne denne håndboken, eller bruk bokknappen i topplinjen. Søket finner ord på alle sidene.',
            'Trykk `Ctrl+K` for å søke etter personer og kjøre kommandoer ved navn — se [[shortcuts]].'
          ]
        }
      }
    },
    projects: {
      title: 'Prosjekter',
      summary:
        'Hver familie, rollebesetning eller historie bor i sitt eget prosjekt. Opprett, gi nytt navn, kopier og del dem.',
      sections: {
        create: {
          title: 'Opprett og bytt prosjekter',
          body: [
            'Klikk **Prosjekter**-knappen i topplinjen for å åpne biblioteket ditt. **Nytt prosjekt** starter et tomt prosjekt; klikk et kort for å åpne det. Navnet på det åpne prosjektet vises alltid på Prosjekter-knappen.',
            'Hvert prosjekt har sine egne personer, relasjoner, egenskaper, tagger, scener, kart og krønike — ingenting lekker mellom dem.'
          ]
        },
        rename: {
          title: 'Gi et prosjekt nytt navn',
          body: ['Det finnes tre måter å gi et prosjekt nytt navn på:'],
          steps: [
            'Åpne **Prosjekt**-menyen i topplinjen og klikk blyanten ved siden av prosjektnavnet.',
            'Høyreklikk **Prosjekter**-knappen i topplinjen og velg **Gi prosjektet nytt navn…**.',
            'På prosjektsiden høyreklikker du et prosjektkort (eller bruker ⋯-menyen) og velger **Gi nytt navn**.'
          ],
          tips: [
            'Et navn kan være opptil 120 tegn. Navnebyttet skjer med en gang og rører aldri personene i prosjektet.'
          ]
        },
        files: {
          title: 'Kopier, eksporter og importer',
          body: [
            '**Dupliser** (på prosjektsiden) lager en uavhengig kopi — kjekt før en stor omorganisering.',
            '**Prosjekt → Eksporter prosjektfil** laster ned prosjektet som én JSON-fil: personer, relasjoner, egenskaper, tagger, scener og krøniken (bilder er ikke med). **Importer prosjektfil** gjør en slik fil om til et nytt prosjekt, så du kan flytte arbeid mellom datamaskiner eller dele det med noen.'
          ]
        },
        present: {
          title: '«Nåtidsåret»',
          body: [
            'Alder, «i live eller ikke» og folketellingen trenger alle å vite hvilket år det er. Som standard bruker Kith det seneste året i dataene dine (siste fødsel, død eller relasjonsdato). For et historisk prosjekt eller et fantasyprosjekt kan du velge ditt eget år under **Prosjekt → Nåtid**; tøm feltet for å gå tilbake til automatisk.'
          ]
        }
      }
    },
    people: {
      title: 'Personer og profiler',
      summary: 'Legg til personer, fyll inn det du vet, og åpne profilkortene deres.',
      sections: {
        add: {
          title: 'Legg til en person',
          body: [
            'Klikk **Legg til person** (＋ i venstre felt) eller trykk `Alt+N`. Bare navnet er påkrevd — alle andre detaljer er valgfrie og kan legges til senere.',
            'For å legge til noen som allerede hører til en person, **høyreklikker du den personen** i en hvilken som helst visning og velger **Legg til slektning → Forelder / Barn / Partner**. Skjemaet åpnes med relasjonen ferdig utfylt.'
          ]
        },
        form: {
          title: 'Personskjemaet',
          body: [
            'Skjemaet har en **levende forhåndsvisning** av personens node til venstre og detaljene til høyre. **Plassene** øverst (navn, kjønn, fødsel, død, markering) er det visningene tegner med; listen under rommer alle de andre egenskapene.',
            'Under **Relasjoner** velger du en brikke som Forelder eller Ektefelle og søker så etter den andre personen — eller skriver et nytt navn for å opprette personen på stedet. Bilder, tagger og notater har egne seksjoner.'
          ],
          tips: [
            'Terningen ved siden av navnet finner på et passende navn ut fra familiens kultur og etternavn — se [[name-gen]].'
          ]
        },
        profile: {
          title: 'Profiler',
          body: [
            'Dobbeltklikk en person i en hvilken som helst visning (eller velg **Vis profil** i menyen deres) for å åpne profilkortet: bilder, datoer, alle egenskaper, slektninger med slektskapsnavn, krønikehendelsene de opplevde, og taggene deres.',
            'Klikk **Rediger** på kortet, eller velg **Rediger…** i høyreklikkmenyen, for å endre hva som helst.'
          ]
        },
        delete: {
          title: 'Slett personer',
          body: [
            'Høyreklikk en person og velg **Slett**, eller velg flere i grafen og bruk handlingspanelet. Relasjonene og bildene deres forsvinner sammen med dem.',
            'En sletting er ett angresteg: trykk `Ctrl+Z` (eller **Angre** i varselet) for å få dem tilbake akkurat slik de var.'
          ]
        },
        folders: {
          title: 'Ordne personer i mapper',
          body: [
            '**Katalog**-fanen i panelet til høyre kan sortere alle i mapper — familier, fraksjoner, kapitler, hva som helst som gjør dem lettere å finne igjen. En person ligger i én mappe om gangen; alle som ikke ligger i noen mappe, står under **Uten mappe**.',
            'Mapper er bare for å holde orden: å flytte noen mellom mapper endrer aldri relasjonene deres, taggene deres eller hvor de står på lerretene.'
          ],
          steps: [
            'Klikk **Ny mappe**-knappen øverst i Katalog-fanen og gi mappen et navn.',
            '**Dra** personer til en mappe for å legge dem der. `Ctrl`-klikk eller `Shift`-klikk for å velge flere først, og dra så en av dem.',
            'Dra en mappe til en annen mappe for å legge den inni, eller til øvre eller nedre kant av en mappe for å endre rekkefølgen.',
            'Ingen dra-og-slipp nødvendig: høyreklikk en person i en hvilken som helst visning og velg **Flytt til mappe**.'
          ],
          tips: [
            'Et lite øyeikon på en rad betyr at personen er på grafen akkurat nå — tidsreisen tar personer som er født senere, av grafen. Traktknappen øverst viser alle, bare de som er på grafen, eller bare de som ikke er det.',
            'Høyreklikk en mappe (eller bruk menyknappen dens) for å gi den nytt navn, gi den en farge, legge til en ny person rett i den, velge alle i den eller slette den. Å slette en mappe sletter aldri personer — de flyttes ett nivå opp.',
            'Et søk i katalogen åpner alle mapper med treff; en mappe der navnet passer, viser alt den inneholder.',
            'Hver mappeendring er ett angresteg: trykk `Ctrl+Z` for å angre. Hvilke mapper som er åpne, huskes bare på denne enheten.'
          ],
          keys: [
            ['→ · ←', 'Åpne eller lukk mappen som har fokus'],
            ['F2', 'Gi mappen som har fokus nytt navn'],
            ['Delete', 'Slett mappen som har fokus'],
            ['Shift+F10', 'Åpne menyen til personen eller mappen som har fokus']
          ]
        }
      }
    },
    media: {
      title: 'Media: stemmer, filmer og brev',
      summary:
        'Legg lydopptak, videoklipp og PDF-dokumenter ved en person, og spill dem av i appen.',
      sections: {
        attach: {
          title: 'Legg ved en fil',
          body: [
            'Hver person kan ha **opptak** (mp3, m4a, wav, ogg, flac…), **filmer** (mp4, webm, mov…) og **dokumenter** (PDF — skannede brev, attester, registre).'
          ],
          steps: [
            'Åpne profilen og bruk **Legg ved en stemme, en film eller et brev** i **Media**-delen — eller slipp filer rett på profilen.',
            'I [[people#form|personskjemaet]] gjør **Vedlegg**-listen under bildene det samme.',
            'Du kan velge eller slippe flere filer på en gang; hver blir sitt eget vedlegg.'
          ]
        },
        play: {
          title: 'Spill av og les',
          body: [
            'En flis for et opptak viser bølgeformen: trykk på den runde avspillingsknappen, så fylles bølgen med aksentfargen mens den spilles. Klikk på en flis for å åpne **visningen** — en stor bølgeform du kan klikke eller dra i, filmspilleren, eller PDF-en, som brettes ut som et brev i den innebygde leseren.',
            'Bare én ting spilles av om gangen: starter du et nytt opptak, pauses det forrige.'
          ],
          keys: [
            ['Mellomrom', 'Spill av eller pause'],
            ['← →', 'Spol 5 sekunder (Shift: 15)'],
            ['Page Up / Page Down', 'Forrige / neste vedlegg'],
            ['Esc', 'Lukk visningen']
          ]
        },
        manage: {
          title: 'Titler, datoer og notater',
          body: [
            'I visningen setter **Rediger detaljer** en tittel, året det ble tatt opp eller skrevet, et notat og en valgfri kobling til en [[chronicle|hendelse]]. Vedlegg vises med det eldste først.',
            'Sletting av et vedlegg kan angres (`Ctrl+Z`) — filen beholdes til ingenting kan hente den tilbake.'
          ],
          tips: [
            'Kan formatet ikke spilles av her, tilbyr skrivebordsappen **Åpne i standardprogram**; på nettet kan du **laste den ned**.'
          ]
        },
        storage: {
          title: 'Hvor filene lagres',
          body: [
            'I skrivebordsappen kopieres filene til appens egen datamappe; i nettleseren lagres de på denne enheten. Hver fil kan være opptil 200 MB, og abonnementet ditt avgjør hvor mange filer og hvor mye plass du kan bruke (se [[account#plans|Abonnementer]]).',
            'Prosjektfiler og delte trær tar med titler, datoer og notater, men **ikke selve filene** — et vedlegg uten fil på denne enheten vises som **Filen mangler**. Dupliserer du et prosjekt, deler kopien filene.'
          ]
        }
      }
    },
    relationships: {
      title: 'Relasjoner',
      summary: 'Foreldre, partnere, venner, rivaler — alle forbindelser mellom to personer.',
      sections: {
        link: {
          title: 'Koble sammen to personer',
          body: [
            'Den raskeste veien er personskjemaet: åpne noen med **Rediger…**, velg en relasjonsbrikke og velg den andre personen.',
            'I grafen velger du to personer (`Shift`-klikk den andre) — handlingspanelet tilbyr alle relasjonstyper mellom dem. Du kan også bruke **Koble**-modusen i handlingshjulet ([[graph-edit#wheel]]).'
          ]
        },
        view: {
          title: 'Relasjoner-visningen',
          body: [
            'Relasjoner-visningen samler alle forbindelser i én søkbar tabell. Høyreklikk en rad for å redigere den, åpne en av personene, markere den som avsluttet eller slette den.',
            '**Typer**-knappen åpner registeret over relasjonstyper, der du kan gi typer nye navn, endre farger og symboler eller lage dine egne — se [[rel-types]].'
          ]
        },
        ended: {
          title: 'Avsluttede relasjoner',
          body: [
            'Et ekteskap som endte i skilsmisse, et vennskap som kjølnet: marker relasjonen som **avsluttet** (fra høyreklikkmenyen eller redigeringsvinduet) og oppgi året hvis du vet det. Når du reiser tilbake i tid, vises den som et stiplet spøkelse etter det året.'
          ]
        },
        siblings: {
          title: 'Søsken finnes automatisk',
          body: [
            'Personer som deler en forelder, er søsken automatisk — du trenger aldri å legge inn en søskenrelasjon for dem. Bruk en egen **søsken**-kobling bare for unntak, som stesøsken.'
          ]
        }
      }
    },
    undo: {
      title: 'Angre, gjør om og lagring',
      summary:
        'Alle endringer lagres av seg selv. Angre går tilbake gjennom både endringer og oppsett.',
      sections: {
        undo: {
          title: 'Angre og gjør om',
          body: [
            'Trykk `Ctrl+Z` for å angre og `Ctrl+X` (eller `Ctrl+Y`, `Ctrl+Shift+Z`) for å gjøre om, eller bruk pilene i topplinjen. En liten melding forteller hva som ble angret.',
            'Angre dekker dataendringer — å legge til, redigere og slette personer, relasjoner, egenskaper og tagger — og holdes for hvert prosjekt.'
          ]
        },
        arrange: {
          title: 'Oppsett kan også angres',
          body: [
            'Å dra personer i grafen, forme om en buet linje, oppdatere et oppsett, en Ordne, flytte en bane på tidslinjen eller en gruppe i Grupper-visningen: alt er ett steg på den samme angrelinjen, så `Ctrl+Z` angrer alltid det siste du gjorde.'
          ]
        },
        save: {
          title: 'Autolagring og lagringspunkter',
          body: [
            'Det finnes ingen Lagre-knapp du må huske: dataene skrives fortløpende. Et **lagringspunkt** er et tillegg — `Ctrl+S` (eller **Prosjekt → Lagre**) tar vare på det gjeldende oppsettet, og **Tilbakestill til lagret** tar deg tilbake dit. En prikk på Prosjekt-knappen betyr at oppsettet er endret siden forrige lagringspunkt.'
          ]
        }
      }
    },
    shortcuts: {
      title: 'Tastatur, mus og menyer',
      summary: 'Høyreklikkmenyer, kommandopaletten og alle hurtigtaster samlet på ett sted.',
      sections: {
        menus: {
          title: 'Høyreklikkmenyer',
          body: [
            'Høyreklikk personer, relasjoner, grupper, scener, prosjektkort, visningsknapper — eller tomt område — for å se hva du kan gjøre der. Menyene åpnes der du klikker og kan styres med tastaturet: piltastene flytter, `→` åpner en undermeny, `Enter` velger, `Esc` lukker, eller du kan skrive de første bokstavene i et menypunkt.',
            'Med tastaturet åpner `Shift+F10` eller `Menu`-tasten menyen for elementet som har fokus.'
          ]
        },
        palette: {
          title: 'Kommandopaletten',
          body: [
            '`Ctrl+K` (`⌘K` på Mac) åpner et søkefelt for både personer og kommandoer. Skriv en del av et navn for å hoppe til en person, eller et verb som «eksporter» eller «tidslinje» for å kjøre en kommando.'
          ]
        },
        global: {
          title: 'Overalt',
          keys: [
            ['Ctrl+K', 'Søk etter personer og kommandoer'],
            ['Ctrl+S', 'Lagre et lagringspunkt'],
            ['Ctrl+Z', 'Angre'],
            ['Ctrl+X · Ctrl+Y', 'Gjør om'],
            ['Alt+1 … 7', 'Bytt visning'],
            ['Alt+N', 'Legg til en person'],
            ['?', 'Åpne denne håndboken'],
            ['/', 'Søk i Katalog, Relasjoner og Prosjekter'],
            ['Shift+F10', 'Åpne hurtigmenyen for elementet som har fokus'],
            ['Esc', 'Lukk en meny eller dialog']
          ]
        },
        graph: {
          title: 'I grafen',
          keys: [
            ['Hold W · Tab', 'Åpne handlingshjulet'],
            ['Shift+klikk', 'Legg en person til utvalget'],
            ['Shift+dra', 'Velg med en boks eller lasso'],
            ['Ctrl+klikk', 'Spor forbindelsen mellom to personer'],
            ['T', 'Vipp brettet i perspektiv'],
            ['Q · E', 'Snu det vippede brettet'],
            ['Alt+dra', 'Endre vipping og vending']
          ]
        },
        timeline: {
          title: 'På tidslinjen',
          keys: [
            ['1 … 6', 'Redigeringsverktøy: legg til, barn, koble, hendelse, flytt i tid, slett'],
            ['Shift+← / →', 'Flytt de valgte livene én bane'],
            ['Ctrl+klikk', 'Spor en forbindelse'],
            ['T · Q · E', 'Vipp og snu']
          ],
          tips: [
            'Snarveier med én bokstav kan slås av under Innstillinger → Generelt hvis de kolliderer med taleinndata eller andre hjelpemidler.'
          ]
        }
      }
    },

    // ── Visningene ─────────────────────────────────────────────────────────
    graph: {
      title: 'Grafen',
      summary: 'Familien som et levende nett av personer og linjer du kan ordne fritt.',
      sections: {
        navigate: {
          title: 'Finn fram',
          body: [
            'Dra i tomt område for å panorere og rull for å zoome. Minikartet i hjørnet viser hvor du er i et stort tre; klikk i det for å hoppe dit.',
            'Høyreklikk tomt område for **Vis alt**, valg av oppsett, **Oppdater oppsett** og grafens stil.'
          ]
        },
        select: {
          title: 'Velg personer',
          body: [
            'Klikk en person for å velge vedkommende: **handlingspanelet** dukker opp med det du kan gjøre — detaljer, rediger, fokus, spor, slektskap, fest. Dobbeltklikk åpner profilen.',
            '`Shift`-klikk legger personer til utvalget; med nøyaktig to valgt viser panelet hvordan de er i slekt og lar deg koble dem. Høyreklikk en person for de samme valgene i en meny, pluss **Legg til slektning** og **Slett**.'
          ]
        },
        layouts: {
          title: 'Oppsett',
          body: [
            'Linjen nederst bytter hvordan grafen er ordnet. Hvert oppsett husker sin egen ordning i den gjeldende scenen, så når du bytter tilbake, ligger alt der du forlot det.'
          ],
          steps: [
            '**Fri** — personene blir liggende akkurat der du slipper dem.',
            '**Organisk** — en mild fysikksimulering trekker slektninger mot hverandre.',
            '**Fødsel** — opp og ned er fødselsåret, med en årslinjal ved siden av.',
            '**Generasjoner** — et ryddig slektstre ovenfra og ned.',
            '**Søkelys** — én hovedperson i midten, alle andre i ringer etter hvor nært de er i slekt.',
            '**Vifte** — et klassisk viftediagram: én person i midten, anene på buer rundt dem.',
            '**Rom** — grafen i 3D (Avansert + Labs).'
          ]
        },
        fan: {
          title: 'Viftediagram',
          body: [
            'Oppsettet **Vifte** setter én person i midten og brer anene ut på buer: foreldre på første ring, besteforeldre på andre, oldeforeldre på tredje — farssiden til venstre, morssiden til høyre, hver halvdel tonet i sin egen farge. Generasjonsnavnene står langs buene.',
            'Stripen øverst viser hvem vifta tilhører. Klikk navnet for å velge en annen (eller høyreklikk en person → **Sett i midten av viftediagrammet**), så glir alle rundt det nye midtpunktet. **180°**, **270°** og **360°** åpner vifta mer; gaffelknappen brer etterkommerne ut nedenfor (en sløyfe); bretteknappen veksler mellom kompakte sektorer og klassiske like plasser.'
          ],
          tips: [
            'En stiplet sirkel er en forelder ingen har registrert ennå — klikk den for å legge til en. En ane som forekommer to ganger (søskenbarn som giftet seg) står ett sted; den andre plassen viser et ekko som peker dit.',
            'Alle som verken er aner eller etterkommere venter, dempet, på de svake banene utenfor vifta.'
          ]
        },
        refresh: {
          title: 'Oppdater og Ordne',
          body: [
            '**Oppdater** legger ut det gjeldende oppsettet helt på nytt. **Ordne** rydder i familier uten å flytte alle andre: søsken i fødselsrekkefølge, par side om side.',
            'Når personer er valgt, virker begge bare på utvalget. Begge er ett angresteg.'
          ]
        },
        tilt: {
          title: 'Perspektivvipp',
          body: [
            'Trykk `T` (eller roter-knappen i linjen nederst) for å legge grafen ned som et brett sett på skrå; `Q` og `E` snur det, og `Alt`-dra endrer begge deler. Alle oppsett fungerer vippet.'
          ]
        },
        lanes: {
          title: 'Baner',
          body: [
            'Baner stiller alle opp i ryddige kolonner, som banene på [[timeline#modes|tidslinjen]]. Slå dem på med `L` eller kolonneknappen i den nederste linjen; de virker i oppsettene Fritt, Fødsel og Generasjoner, og hvert oppsett i hver scene husker sin egen innstilling.',
            'Personer deler en bane når de ikke overlapper — en besteforelder og et barnebarn kan stå i samme kolonne. Slipp noen på en opptatt plass, så glir den som står der én bane til side; skyvingen stopper ved første ledige bane, så ingen andre flytter seg.'
          ],
          steps: [
            'Trykk `L` (eller åpne kolonneknappen og huk av **Baner**). Alle glir til nærmeste ledige bane og beholder rekkefølgen fra venstre mot høyre.',
            'Dra en person. Banen under lyser opp, og de som er i veien flytter seg før du slipper.',
            'Slipp på venstre halvdel av en bane for å skyve personene der mot høyre, på høyre halvdel for å skyve dem mot venstre. Hold `Shift` mens du slipper for å åpne en helt ny bane i stedet — eller huk av **Åpne alltid en ny bane** i kolonnemenyen for å gjøre det til standard (da skyver `Shift`).'
          ],
          tips: [
            'Kolonneknappen stiller også banebredden, og **Lukk hull** fjerner tomme baner. Hver av disse, og det å slå baner av eller på, er ett angresteg.',
            'Oppdater, Ordne og nye personer havner alle på baner mens de er på.',
            'Når du slår av baner, går alle tilbake dit de stod før du slo dem på (i Fødsel og Generasjoner er det bare kolonnene som går tilbake). Huk av **Behold plasseringer** i kolonnemenyen for å la alle bli stående i banen sin i stedet.'
          ],
          keys: [
            ['L', 'Baner av / på'],
            ['Shift', 'Mens du slipper: sett inn en ny bane']
          ]
        }
      }
    },
    'graph-edit': {
      title: 'Redigering i grafen',
      summary: 'Handlingshjulet, redigeringsmoduser, boksvalg og festing.',
      sections: {
        wheel: {
          title: 'Handlingshjulet',
          body: [
            'Hold `W` (eller `Tab` når grafen har fokus) for å åpne et hjul av redigeringsmoduser rundt pekeren: slett, legg til, koble som en type, tagg, mal, fest og mer. Sveip mot en av dem og slipp for å velge den. Mens en modus er på, utfører klikk den handlingen; `Esc` slår den av.',
            'Du velger selv hva hjulet skal inneholde — tannhjulet i hjulet åpner oppsettet.',
            'Tidslinjen og Grupper har sitt eget hjul med egne moduser — se [[timeline#wheel|tidslinjens hjul]] og [[groups#wheel|gruppehjulet]].'
          ]
        },
        marquee: {
          title: 'Velg mange på en gang',
          body: [
            '`Shift`-dra på tomt område tegner en boks (eller en lasso — velg i verktøylinjen). Panelet som dukker opp, lar deg avgrense fangsten til personer eller relasjoner, endre flere relasjoner på en gang, gi nodene stil eller slette alt du fanget, i ett angresteg.'
          ]
        },
        pin: {
          title: 'Festing og nodestiler',
          body: [
            'I Organisk-oppsettet holder fysikken personene i bevegelse; **Fest** holder en person der den er. Handlingspanelet setter også en nodes størrelse og farge for bare denne scenen — fint for å la hovedpersonene skille seg ut.'
          ]
        },
        shape: {
          title: 'Form linjer med knekkpunkter',
          body: [
            'Hvilken som helst linje i grafen kan bøyes for hånd. Velg **Form linjer** (pennen i Rediger-pillen, eller legg den på handlingshjulet) og hold pekeren over en linje: den lyser opp, og et lite **+** viser hvor et punkt vil havne. Klikk for å legge til et punkt og dra det — linjen går nå gjennom det, uansett hvilken linjetype grafen bruker.',
            'Et punkt er enten en **jevn** bue eller et **hjørne**. Dobbeltklikk et punkt for å bytte; linjen glir over fra den ene formen til den andre. Hjørner får en liten avrunding, så knekker ser tegnet ut, ikke hakkete.'
          ],
          steps: [
            'Dra et punkt for å flytte det. Det fester seg til vannrette, loddrette og 45°-løp og retter seg inn etter naboene og personene på skjermen — stiplede hjelpelinjer viser hva det festet seg til. Hold `Alt` mens du drar for å plassere det fritt.',
            'Fjern et punkt med `Alt`-klikk, eller velg det og trykk `Delete`. Høyreklikk et punkt eller en linje for **Gjør til hjørne**, **Gjør jevn**, **Rett ut linjen** og **Tilbakestill formen**.',
            'Punktene følger begge personene når de flyttes, hører til scenen, og hver bevegelse er ett steg for `Ctrl+Z`. Velg en formet linje utenfor modusen, så kan punktene fortsatt dras.'
          ],
          tips: [
            'En linje kan ha opptil 24 punkter. Formene lagres per scene, så en annen scene kan fortelle den samme historien med rette linjer.'
          ],
          keys: [
            ['Dobbeltklikk', 'Et punkt: hjørne ↔ jevn'],
            ['Alt+klikk', 'Fjern et punkt'],
            ['Delete', 'Fjern det valgte punktet'],
            ['Piltaster', 'Flytt det valgte punktet litt (Shift: 10×)'],
            ['Alt (mens du drar)', 'Ingen festing']
          ]
        }
      }
    },
    scenes: {
      title: 'Scener',
      summary: 'Lagrede oppsett av en visning — flere versjoner av de samme personene.',
      sections: {
        what: {
          title: 'Hva er en scene?',
          body: [
            'En scene husker hvordan en visning er lagt ut: posisjoner, oppsettstype, nodestiler og hvilke grupper som er plassert. Graf, Tidslinje og Grupper har hver sine scener, vist som faner øverst i visningen.',
            'Bruk scener for å ha flere versjoner side om side — «Hele familien», «Morssiden», «1920-tallet» — uten å miste noen av dem.'
          ]
        },
        manage: {
          title: 'Legg til, gi nytt navn og fjern',
          body: [
            '＋ på slutten av fanene legger til en scene. **Høyreklikk en fane** for å gi den nytt navn, duplisere den eller slette den. Å slette en scene sletter aldri personer — bare det oppsettet.'
          ]
        }
      }
    },
    timeline: {
      title: 'Tidslinjen',
      summary: 'Hvert liv som en linje gjennom årene, med ekteskap, barn og epoker.',
      sections: {
        read: {
          title: 'Slik leser du tidslinjen',
          body: [
            'Hver person er en livslinje fra fødsel til død. Par er bundet sammen med et tau; barn henger ned fra foreldrenes stamme; en linje som går under et levende liv, får en bro så du fortsatt kan følge den. Hold pekeren over en familielinje for å se hvem den forbinder.',
            'Klikk et liv for å velge det, dobbeltklikk for å åpne profilen, og høyreklikk for menyen.'
          ]
        },
        modes: {
          title: 'Baner, Spire og Elver',
          steps: [
            '**Baner** — hvert liv har sin egen bane.',
            '**Spire** — barn vokser ut av foreldrenes stamme, og baner gjenbrukes når eieren er borte: kompakt og flytende.',
            '**Elver** — hver husholdning er en kanal; barn fødes inne i den og drar når de gifter seg eller blir voksne.'
          ]
        },
        edit: {
          title: 'Redigering på tidslinjen',
          body: [
            '**Rediger**-feltet (tastene `1`–`6`) har verktøy for å legge til en person, legge til et barn, koble to liv, markere et hendelsesspenn, flytte et liv i tid og slette. Dra et liv sidelengs for å flytte banen; `Shift+←/→` dytter utvalget.',
            'Slå på **Tidsdra** i toppfeltet for å dra liv opp og ned i tid — fødsel og død flyttes sammen, som ett angresteg.'
          ]
        },
        wheel: {
          title: 'Tidslinjens handlingshjul',
          body: [
            'Hold `W` (eller `Tab` etter at du har klikket på tidslinjen) for å åpne det samme hjulet som i grafen, fylt med tidslinjens verktøy. Sveip mot ett og slipp: velger du **Legg til**, **Barn**, **Koble**, **Hendelse**, **Flytt i tid** eller **Slett**, lyser det samme verktøyet på Rediger-skinnen, så hjulet, skinnen og tastene `1`–`6` alltid er enige.',
            'Hjulet har også handlinger skinnen ikke har: **Spor** (klikk på to liv for å lyse opp kjeden mellom dem), **Slektskapslinse** (se familien med det valgte livets øyne), **Tidsdrag** og **Velg**. Et raskt trykk på tasten, eller `Esc`, avslutter verktøyet.'
          ],
          tips: [
            'Tannhjulet etter Rediger-skinnen, eller `C` mens hjulet er åpent, lar deg velge hva hver av de åtte retningene gjør. Oppsettet lagres per prosjekt.'
          ]
        },
        camera: {
          title: 'Tidsforvrengning og vipp',
          body: [
            '**Strekk travle år** gjør aksen bredere der mange ble født, og klemmer sammen de tomme århundrene. `T` vipper tidslinjen i perspektiv, akkurat som grafen. Begge finnes også i Stilstudioets kapitler for Tidslinje.'
          ]
        }
      }
    },
    groups: {
      title: 'Grupper',
      summary: 'Samle personer etter taggene deres — hus, laug, grener, lag.',
      sections: {
        what: {
          title: 'Slik fungerer grupper',
          body: [
            'En gruppe er en [[tags|tagg]] plassert i Grupper-visningen. Alle som har taggen, samles rundt den. Dra en person inn i en gruppe for å gi vedkommende taggen; dra personen ut for å ta den bort.'
          ]
        },
        zones: {
          title: 'Ringer og Venn',
          body: [
            'Bytt verktøylinjen mellom **Ringer** (hver gruppe en skive med medlemmene bundet til seg) og **Venn** (hver gruppe en elastisk membran — grupper som deler medlemmer, overlapper rundt dem).'
          ]
        },
        manage: {
          title: 'Administrer grupper',
          body: [
            '**Administrer** åpner én liste over alle tagger og egenskapstyper: gi nytt navn, endre farge, plasser i eller fjern fra scenen, lås, endre rekkefølge og legg til effekter. Høyreklikk en gruppe på lerretet for hurtigversjonen.',
            'En ny scene kan starte ferdig fylt: velg taggtypene du vil ha, så plasseres alle tilhørende grupper i en ring.'
          ]
        },
        wheel: {
          title: 'Gruppenes handlingshjul',
          body: [
            'Hold `W` (eller `Tab` etter at du har klikket på lerretet) for å åpne handlingshjulet med Grupper-modusene. Mens en modus er på, gjør klikk jobben og dra panorerer bare: **Legg til** en person (klikk inne i en gruppe, så blir de med), **Legg i gruppe** (klikk på en person, så en gruppe), **Ta ut av gruppe**, **Ny gruppe** der du klikker, **Plasser** eller **Ta av scenen**, **Ny farge**, **Rediger gruppe** og **Slett** (klikk to ganger for å bekrefte).',
            'En modus kan også veksle én bestemt gruppe: klikk på folk for å legge dem i den eller ta dem ut. De samme modusene ligger på **Rediger**-skinnen i verktøylinjen; `Esc` eller et raskt trykk på tasten avslutter modusen.'
          ],
          tips: [
            'Trykk `C` mens hjulet er åpent, eller tannhjulet på Rediger-skinnen, for å velge de åtte retningene. Oppsettet lagres per prosjekt.'
          ]
        }
      }
    },
    directory: {
      title: 'Katalogen',
      summary: 'Alle som kort — søkbare, sorterbare og vist i et dusin stiler.',
      sections: {
        browse: {
          title: 'Finn personer',
          body: [
            'Skriv i søkefeltet (eller trykk `/`) for å filtrere etter navn. Sorteringsmenyen ordner etter navn, alder, fødsel og mer. Høyreklikk et kort for personens meny.'
          ]
        },
        filter: {
          title: 'Filtre',
          body: [
            'Filterpanelet avgrenser etter livsdatoer, kjønn, grupper (delt inn etter taggtype) og hvilken som helst **egenskap**: valg, ja/nei, tallområder eller tekst. Filtrene kombineres — en person må passe til alle.'
          ]
        },
        mediums: {
          title: 'Visningsmoduser',
          body: [
            'Modusbryteren viser de samme personene som et rutenett, en karusell, en hånd eller en kortstokk, en sekskantet **Bikube**, en **Filmrull**, et redigerbart **Regneark** ([[sheet]]) — og bak utstillingsgalleriet stiler som Mannskap, Kodeks, Bevis, Grunnstoffer, Rangering og Bobler.'
          ]
        }
      }
    },
    sheet: {
      title: 'Regneark-modus',
      summary: 'Rediger alle som i et regneark: skriv, lim inn, fyll ned og sorter.',
      sections: {
        edit: {
          title: 'Rediger celler',
          body: [
            'Hver egenskap er en kolonne. Klikk en celle og skriv, eller trykk `Enter` for å åpne redigeringsfeltet; piltastene flytter mellom cellene. Hver endring lagres med en gang og kan angres.'
          ]
        },
        paste: {
          title: 'Lim inn fra et regneark',
          body: [
            'Kopier en blokk fra Excel eller Google Sheets og lim den inn i arket. Rader etter slutten blir nye personer — den raskeste måten å få en liste inn i Kith på. **Fyll ned** kopierer en verdi til cellene under.'
          ]
        },
        columns: {
          title: 'Kolonner',
          body: [
            'Sorter ved å klikke en overskrift, dra kanten for å endre bredden, skjul kolonner du ikke trenger, eller legg til en ny egenskap som kolonne. Oppsettet huskes for hvert prosjekt.'
          ]
        }
      }
    },
    map: {
      title: 'Kart',
      summary: 'Tegn verdenen familien levde i, og se dem reise gjennom den.',
      sections: {
        make: {
          title: 'Lag et kart',
          body: [
            'Generer en verden å starte fra, eller tegn din egen: terreng, riker (som kan følge en tagg), veier, elver, grenser, steder og etiketter. Velg en stil — pergament, fantasy, tusjmaling, høyteknologi eller atlas.',
            'Velg en linje eller et område for å se håndtakene: dra et midtpunkt for å legge til et hjørne, `Alt`-klikk et hjørne for å fjerne det. Høyreklikk hva som helst på kartet for menyen.'
          ]
        },
        people: {
          title: 'Personer på kartet',
          body: [
            'Åpne kartets **Personskuff** og dra noen inn på kartet for å plassere brikken deres. Flytt en brikke i et bestemt år for å registrere et stopp på reisen — så animerer kartet reisene deres.'
          ]
        },
        time: {
          title: 'Tid på kartet',
          body: [
            'Objekter og hendelser kan ha et fra- og til-år. Dra i eller spill av tidslinjen for å se grenser endre seg og personer flytte. Krønikehendelser som nevner et sted på kartet, blusser opp der når de skjer.'
          ]
        },
        tools: {
          title: 'Nyttige verktøy',
          keys: [
            ['Ctrl+F', 'Finn et sted eller objekt'],
            ['U', 'Linjal'],
            ['?', 'Kartets egen oversikt over hurtigtaster'],
            ['Alt', 'Hold for å slå av festing mens du tegner']
          ]
        }
      }
    },
    character: {
      title: 'Figurskaperen',
      summary: 'Design et utseende for hver person — i 2D-kunststiler eller som en 3D-modell.',
      sections: {
        create: {
          title: 'Lag et utseende',
          body: [
            'Figur-visningen dukker opp i **Avansert**-modus med **Labs** slått på. Velg en person og en kunststil, og endre deler, farger og proporsjoner. **Bruk som portrett** gjør resultatet til bildet deres.',
            'Barn kan arve utseende fra foreldrene, blandet som gener.'
          ]
        },
        styles: {
          title: 'Stiler og 3D',
          body: [
            '2D-stilene er anime, realistisk, enkel og tegneserie. **3D**-stilen er et komplett figurstudio: glidebrytere for ansikt og kropp, hud, hår, antrekk og lysoppsett — dra punkter i ansiktet for å forme det direkte.'
          ]
        }
      }
    },

    // ── Forstå familien din ────────────────────────────────────────────────
    kinship: {
      title: 'Slektskap',
      summary: 'Hva alle er for hverandre: navn, delt DNA og familiens struktur.',
      sections: {
        lens: {
          title: 'Slektskapslinsen',
          body: [
            'Åpne slektskapspanelet fra grafens toppfelt (eller en persons meny → **Slektskapslinse**) og velg en person: alle andre merkes med hva de er for vedkommende — tante, tremenning, svigerinne …'
          ]
        },
        walk: {
          title: 'Vandring og innsikt',
          body: [
            '**Vandring** går gjennom familien ledd for ledd fra én person. **Innsikt** finner nøkkelpersonene (de som ville splittet familien om de ble fjernet), grunnleggerne og par som allerede var i slekt. Det finnes en quiz også.'
          ]
        },
        names: {
          title: 'Språk for slektskapsnavn',
          body: [
            'Slektskapsnavn finnes på engelsk, norsk, forenklet og tradisjonell kinesisk. Kinesiske navn følger det ekte systemet — 堂/表, 伯/叔 etter alder — og valget er uavhengig av appspråket.'
          ]
        },
        dna: {
          title: 'Delt DNA',
          body: [
            'For blodsslektninger anslår Kith forventet andel delt DNA og viser den på sporkortet og blodlinjemåleren. Bare forelder–barn-koblinger teller; adopsjon gir juridisk slekt, ikke blodsbånd.'
          ]
        }
      }
    },
    trace: {
      title: 'Forbindelsesspor',
      summary: 'Hvordan henger disse to personene sammen? Følg kjeden.',
      sections: {
        how: {
          title: 'Sporing',
          body: [
            '`Ctrl`-klikk én person og så en annen, eller trykk **Spor** i handlingspanelet (høyreklikk → **Spor forbindelse til…**) og velg den andre. Den korteste kjeden mellom dem lyser opp med flytende linjer, og et kort viser hvert ledd.',
            'Det fungerer både i grafen og på tidslinjen.'
          ]
        },
        picker: {
          title: 'Velge den andre personen',
          body: [
            'Etter **Spor** dukker det opp et kort «Fra … til…» med et søkefelt: skriv noen bokstaver, flytt med piltastene og trykk `Enter`. `Esc` avbryter. Kameraet glir slik at hele kjeden synes.',
            '`Ctrl`-klikk på lerretet virker fortsatt mens kortet er åpent. Fra katalogen eller andre lister åpner **Spor forbindelse til…** grafen med kortet klart.'
          ]
        },
        read: {
          title: 'Slik leser du kortet',
          body: [
            'Kortet navngir relasjonen («firmenning»), viser buen gjennom felles stamfar eller stammor og, for blodsslektninger, delt DNA. Klikk et ledd for å hoppe til den personen.'
          ]
        }
      }
    },
    'time-travel': {
      title: 'Tidsreiser og folketelling',
      summary: 'Bla gjennom årene og se familien forandre seg.',
      sections: {
        slider: {
          title: 'Tidsglideren',
          body: [
            'I Graf og Tidslinje bestemmer tidsglideren hvilket år du ser på. Personer som ennå ikke er født, blekner bort, de døde dempes, og avsluttede relasjoner blir stiplede spøkelser. Trykk på spill av for å se årene rulle forbi.'
          ]
        },
        census: {
          title: 'Folketellingen',
          body: [
            'Personknappen på glideren åpner en levende folketelling for året: hvor mange som levde, par, snittalder, fødsler og dødsfall i tiåret, generasjonene i live, den eldste — og en alderspyramide. Klikk i diagrammet for å reise til det året.'
          ]
        }
      }
    },
    chronicle: {
      title: 'Krøniken',
      summary: 'Epoker og hendelser som gir familien sin historie.',
      sections: {
        eras: {
          title: 'Epoker',
          body: [
            'En epoke er et navngitt tidsrom — en krig, en regjeringstid, «årene på gården». Legg til dine egne eller en ferdig pakke (verdenshistorie, generasjoner, århundrer, fantasy-tidsaldre).'
          ]
        },
        events: {
          title: 'Hendelser',
          body: [
            'En hendelse har en dato eller et tidsrom, en type, en viktighet og en rollebesetning av personer. Den vises i profilen til alle i rollebesetningen.'
          ]
        },
        where: {
          title: 'Hvor den vises',
          body: [
            'Slå på krøniken (rull-knappen) på Tidslinje eller Graf for å tegne epoker som bånd og hendelser som merkelapper. Tidsglideren viser gjeldende epoke, og hendelser som nevner et sted på kartet, blusser opp der.'
          ]
        }
      }
    },
    calendars: {
      title: 'Kalendere',
      summary: 'Verdenens egen måte å telle tiden på — med måneder, epoker og alt.',
      sections: {
        create: {
          title: 'Lag en kalender',
          body: [
            'Åpne **Kalendere…** fra Prosjekt-menyen (eller kommandopaletten). Start fra en ferdig tidsregning — et fantasy-år på 360 dager, et måneår med tretten tidevann, et år med festdager utenfor månedene, en sci-fi-standardsyklus — eller fra en tom.',
            'Gi enhetene navn (år, måned, dag — eller syklus, fase, rotasjon), list opp månedene med lengden deres, merk festdager som står utenfor månedene, og legg til en skuddårsregel. Almanakkhjulet over legger seg om mens du redigerer.'
          ]
        },
        eras: {
          title: 'Epoker og forankring',
          body: [
            'En epoke gir årene et merke: **304 EG**. En epoke som teller ned, nummererer årene baklengs fra starten, så **1 FL** er året før **1 EL**. Under panseret er år 0 og negative år helt vanlige år.',
            '**Forankringen** knytter kalenderen til en gregoriansk dag. Den lar prosjekter som blander kalendere sortere, regne alder og stå på linje på én tidslinje — velg hvilken som helst dag som passer historien.'
          ]
        },
        dates: {
          title: 'Datoer i en kalender',
          body: [
            'Når et prosjekt har en kalender, bruker alle datofelt den: velg epoke, skriv året, velg måned etter navn og en dag. Den lille kalenderbrikken på en dato regner den om — samme dag, talt på en annen måte.',
            'En **Kalenderdato**-egenskap er låst til én kalender. Fødsel og død kan også bruke en.'
          ],
          tips: [
            'Skriv en dato under **Prøv en dato** i redigeringen for å se den i alle de andre kalenderne samtidig.'
          ]
        },
        display: {
          title: 'Slik vises datoer',
          body: [
            'Velg hvilken kalender prosjektet viser datoene i — i redigeringen eller med kalenderbrikken på tidslinjen. Tidslinjens årsakse merkes om (ingenting flytter seg), og profiler, livsetiketter og tidsglideren følger med.'
          ]
        },
        delete: {
          title: 'Slette en kalender',
          body: [
            'En kalender ingen bruker, slettes rett og slett. Hvis datoer fortsatt bruker den, regnes de først om til gregoriansk — de samme dagene — i ett steg du kan angre. En dato der kalenderen mangler, viser de rå tallene med en liten advarsel.'
          ]
        }
      }
    },
    dynamics: {
      title: 'Relasjonsdynamikk',
      summary: 'Hvor varmt eller kaldt hvert bånd føles — og hvor sterkt.',
      sections: {
        feeling: {
          title: 'Følelse og intensitet',
          body: [
            'Hver relasjonstype har en standard **følelse** fra kald til varm (en rivalisering er kald, et ekteskap varmt). Enhver enkeltrelasjon kan overstyre den og sette sin egen **intensitet**.'
          ]
        },
        lens: {
          title: 'Dynamikk-linsen',
          body: [
            'Slå på **Dynamikk** i grafens Relasjoner-panel for å farge hver linje fra kald til varm, gi den tykkelse etter intensitet og sette en ring rundt hver person etter den samlede temperaturen.'
          ]
        }
      }
    },
    sources: {
      title: 'Kilder og sikkerhet',
      summary: 'Si hvor hvert faktum kommer fra, og hvor sikker du er på det.',
      sections: {
        cite: {
          title: 'Henvise til en kilde',
          body: [
            'Hver egenskapsverdi og hver relasjon har en liten **sitattegn**-knapp ved siden av seg — i personskjemaet, på profilen og i [[relationships]]-visningen. Åpne den for å krysse av kildene et faktum kommer fra, eller skriv en tittel for å opprette en ny kilde og henvise til den med én gang.',
            'Fakta med kilder får små nummererte merker. Hold pekeren over et merke for å se kildekortet; klikk for å åpne kilden i biblioteket. Nederst på profilen står alle kildene den henviser til, nummerert som fotnoter.'
          ],
          tips: [
            'Et faktum kan ha en sikkerhet uten kilde, eller kilder uten sikkerhet — bruk det du vet.'
          ]
        },
        confidence: {
          title: 'Hvor sikker er du?',
          body: [
            'Den samme lille dialogen setter sikkerheten i fire trinn: **Sikker**, **Sannsynlig**, **Mulig** og **Spekulativ**. Sikker er standard og tegnes ikke annerledes.',
            'Usikre verdier får et lite ≈ på profilen; usikre bånd tegnes **prikket** i grafen — glissere og svakere jo mindre sikkert. Avsluttede bånd er fortsatt stiplet, så de to ser aldri like ut.'
          ]
        },
        library: {
          title: 'Kildebiblioteket',
          body: [
            'Biblioteket samler prosjektets kilder: tittel, type (folketelling, kirkebok, brev, intervju, nettsted, bok …), forfatter, dato, hvor den oppbevares, en lenke, et notat og hvor pålitelig den er (**primær**, **sekundær** eller **avledet**). Hver kilde viser hvor ofte den er henvist til og hvem som henviser til den.',
            'Åpne det fra en profil, fra personskjemaet eller med `Ctrl+K` og «Kilder». Når du sletter en kilde, fjernes henvisningene overalt i ett steg som kan angres; selve faktaene blir stående.'
          ]
        },
        lens: {
          title: 'Sikkerhetslinsen',
          body: [
            'Slå på **Sikkerhet** i grafens Relasjoner-panel (eller fra kommandopaletten). Sikre fakta står skarpt; usikre bånd løses opp i prikker i trinnets farge, og personer med et usikkert faktum får en ring. Endringen brer seg utover fra den valgte personen.',
            'En liten tegnforklaring viser de fire trinnene og hvor mange bånd som hører til hvert.'
          ]
        },
        timeline: {
          title: 'På tidslinjen',
          body: [
            'En usikker fødsels- eller dødsdato får den enden av livslinjen til å **fjære ut** i falmende perler. Usikre ekteskap gjør tauet prikket, og usikkert foreldreskap gjør barnets gren prikket.'
          ]
        }
      }
    },
    loops: {
      title: 'Familiesløyfer',
      summary: 'Myke omriss rundt en forelder eller et par og etterkommerne deres.',
      sections: {
        what: {
          title: 'Tegn sløyfer',
          body: [
            'I grafens **Fokus**-panel tegner **Familiesløyfer** et flytende omriss rundt en mor, en far eller et par og barna deres, opptil fire generasjoner ned. Filtrer på døtre eller sønner for å følge én linje, og velg en stil: glorie, dis, akvarell, lasso, marsj, prikket, nordlys, boble eller komet.'
          ]
        },
        look: {
          title: 'Former og finjustering',
          body: [
            '**Form** bestemmer selve omrisset, uansett stil: **Rund** er en myk klatt, **Firkantet** pakker alle inn i bokser koblet som et slektstre, og **Sky** gir kanten små buede bølger.',
            'Under **Finjuster** viser en forhåndsvisning en forelder og to barn mens du drar. **Strek** styrer hvor tykk løyfen tegnes (for Dis hvor myk den er, for Prikket perlestørrelsen), **Luft** avstanden mellom hver person og løyfen, og **Midje** hvor tynn eller tykk løyfen er mellom to personer. **Tilbakestill** setter alle tre tilbake.'
          ]
        }
      }
    },
    anomalies: {
      title: 'Anomalier',
      summary:
        'Spesielle tilstander som bøyer et liv: delte sjeler, tidsreiser, besettelse, gjenfødsel.',
      sections: {
        what: {
          title: 'Hva en anomali er',
          body: [
            'En **anomali** gir én eller flere personer en spesiell tilstand som vanlige relasjoner ikke kan beskrive. Den tegnes som levende effekter rundt dem i [[graph]] og [[timeline]], vises som et merke i personlisten og står i hver profil under **Spesiell tilstand**.',
            'En anomali endrer aldri personene selv: slett den, og de forblir akkurat som før.'
          ]
        },
        kinds: {
          title: 'De åtte typene',
          body: [
            '**Én sjel, to kropper** (2–6 personer): en pustende hinne forbinder kroppene, og to gnister farer langs et åttetall mellom dem.',
            '**Tidsreisende** (1 person, med hopp): en klokkering sveiper rundt dem. Hvert hopp har et år det forlater og et år det lander, og kan gå bakover.',
            '**Sjel i en annens kropp** (2 personer, sjelen først): en spøkelsesaktig strøm flyter fra sjelen inn i verten, som bærer en spøkelsesdobbeltgjenger. Valgfrie år forteller når sjelen gikk inn og ut.',
            '**Gjenfødt** (2–12 personer, i rekkefølge): en tråd av glør går fra liv til liv, hvert merket med en lotus og et romertall.',
            '**Alternative selv** (2–6 personer): en knitrende revne og en speilrute står mellom versjonene.',
            '**Vendt tilbake fra døden** (1 person): spøkelsesflammer og en brutt ring, med årene de kom tilbake og ble lagt til hvile igjen.',
            '**Udødelig** (1 person): en glorie og en langsomt roterende ouroboros.',
            '**Endret aldring** (1 person): en frossen urskive med rim og stoppede visere. Se [[anomalies#age|Fysisk alder]].'
          ]
        },
        age: {
          title: 'Fysisk alder',
          body: [
            'En kropp kan gå etter sin egen klokke. En **tidsreisende** som dro som 30-åring i 2020 og landet i 1850, er fortsatt 30 der; en som sov i stase i femti år, våkner ikke eldre; de **udødelige** slutter å eldes ved 25. Overalt der appen viser en alder (profilen, katalogen, Alder-kolonnen i arket, grafens aldersetiketter, [[timeline|tidslinjen]] og folketellingen) viser den denne **fysiske alderen**.',
            'Det meste kommer fra selve anomalien: hoppene til en tidsreisende tar alderen med seg, og de udødelige stopper ved 25. For alt annet bruker du typen **Endret aldring**: strekk der kroppen er frosset, saktere eller raskere.'
          ],
          steps: [
            'Åpne en anomali med én person (tidsreisende, vendt tilbake fra døden, udødelig eller endret aldring). Redigeringsvinduet viser en **Aldring**-del med personens aldringsgraf: kalenderår bortover, fysisk alder oppover.',
            'Legg til et strekk og gi det år og en fart (Frosset, ×0,5, ×2 …). La et år stå tomt for «fra fødselen» eller «for godt».',
            'Eller dra i selve grafen: kantene flytter et strekk, midten opp eller ned setter farten, stopplinjen setter alderen de stopper ved, og endene av et hopp flytter årene.'
          ],
          tips: [
            'Profilen viser begge klokkene (kroppens alder og kalenderårene siden fødselen) og, for de gjenfødte, forrige og neste liv med sjelens samlede alder.',
            'På tidslinjen holder livslinjene seg i kalenderår, men får et merke for hvert tiende fysiske år: ingen langs et frosset strekk, og et brudd med alderen ved hvert hopp. Hold pekeren over livet for å lese alderen i et hvilket som helst år.',
            'Bryteren **Fysisk** i folketellingen teller alder etter hver kropps egen klokke; slå den av for kalenderalder.'
          ]
        },
        create: {
          title: 'Gi noen en spesiell tilstand',
          steps: [
            'Høyreklikk en person (eller et utvalg) og velg **Gi en spesiell tilstand …**, deretter en type. Du kan også bruke **Ny anomali** i grafens Fokus-panel eller i kommandopaletten (`Ctrl+K`).',
            'Velg personene. For typer der rekkefølgen betyr noe (sjel så vert, de gjenfødtes liv) bruker du pilene til å endre rekkefølgen.',
            'Legg til datoene typen bruker, en valgfri tittel, en farge og et notat, og velg **Opprett**.'
          ],
          tips: [
            'Hver type trenger et minste antall personer. Sletter du noen så en anomali får for få, forsvinner den også.',
            'Å opprette og redigere anomalier kan angres som alle andre endringer.'
          ]
        },
        graph: {
          title: 'I grafen',
          body: [
            'Hold over en effekt for å løfte den fram og dempe de andre. Klikk for å velge personene; dobbeltklikk for å redigere. Nye anomalier tennes med et smell.',
            'Delen **Anomalier** i Fokus-panelet viser alle anomaliene. Slå effektene av eller på, bytt **Bevegelse** mellom Full og Rolig, og vis eller skjul rolleetiketter. Samle-knappen ved hver av dem glir personene inn i typens formasjon (sjelen svever over verten, livene på en bue, de alternative jegene speilet) som ett trinn som kan angres.',
            'I **Fødsel**-oppsettet åpner en tidsreisendes hopp seg som ormehull mellom årene de forlater og lander i.'
          ],
          tips: ['Samling fungerer i alle 2D-oppsett unntatt Rampelys.']
        },
        timeline: {
          title: 'På tidslinjen',
          body: [
            'Tidslinjen tegner anomaliene gjennom årene: ormehull for hvert hopp, en passasje mellom sjel og vert i årene besettelsen varer, romertall som binder sammen de gjenføddes liv, en flette mellom tvillingsjeler, en søm mellom alternative jeg, en spøkelsesstrekning for de som vendte tilbake og en forgylt livslinje for de udødelige.'
          ]
        }
      }
    },
    'tag-clusters': {
      title: 'Taggklynger',
      summary: 'Samle folk i nabolag på grafen etter taggene deres.',
      sections: {
        strip: {
          title: 'Taggstripen',
          body: [
            'Slå på magneten i grafens topplinje for å åpne **taggstripen**. Fanene er taggtypene dine (tagger uten type ligger under **Uten type**); hver fane viser typens tagger som brikker i sine egne farger, med hvor mange som bærer dem.',
            'Klikk en brikke, så glir medlemmene sammen til et nabolag, pakket inn i en myk hinne i taggens farge med navnet øverst. Klikk igjen, så driver de tilbake. **Klynge alle** gir hver tagg av typen sitt eget nabolag på én gang, i størrelse etter hvor mange den har.'
          ],
          tips: [
            'Den som er med i to klyngede tagger, havner der de to nabolagene møtes.',
            'Familielinjene trekker fortsatt, så de strekker seg mellom klyngene – en rask måte å se hvordan hus, fraksjoner eller krefter henger sammen.',
            '**Trekk** styrer hvor tett klyngene samles (samme innstilling som [[physics|Klyngetrekk]] i stilstudioet). Viskelæret fjerner alle klynger.'
          ]
        },
        layouts: {
          title: 'Klynger i hvert oppsett',
          body: [
            'I **Organisk** er klyngene en levende kraft: oppsettet puster videre rundt dem. I **Fri** glir folk til nabolaget sitt og blir festet der. I **Fødsel** og **Generasjoner** flytter folk seg bare sidelengs, så årstall og generasjonsrader forblir riktige.',
            'Hver scene husker sine egne klynger for hvert oppsett. Klynging endrer bare visningen – aldri dataene dine. Det virker også når du besøker andres tre, og når du fjerner klyngene, går alle tilbake dit de var (unntatt folk du har flyttet for hånd i mellomtiden). Spotlight og Rom har ikke klynger.'
          ]
        }
      }
    },
    physics: {
      title: 'Fysikk',
      summary: 'Kreftene som ordner det organiske oppsettet, hver med et bilde av hva den gjør.',
      sections: {
        forces: {
          title: 'Kreftene',
          body: [
            'Åpne **Stil** og grafens kapittel **Fysikk**. **Sentrumstyngde** holder et vidstrakt tre samlet, **Linkavstand** bestemmer hvor lange relasjonslinjene vil være, og **Generasjonstrekk** trekker folk inn i rader etter generasjon, med stamforeldrene øverst.',
            'I avansert modus får du også **Linjestyrke** (hvor elastiske linjene er), **Frastøting** (hvor hardt folk skyver hverandre unna), **Kollisjonsavstand** (rommet rundt hver person) og **Klyngetrekk** (hvor tett [[tag-clusters|taggklynger]] samles).'
          ],
          tips: [
            'Oppsettet legger seg på nytt et øyeblikk etter at du slipper glidebryteren, ikke for hvert steg.',
            'Tilbakestill kapittelet for å gå tilbake til standardverdiene.'
          ]
        },
        help: {
          title: 'Hva gjør denne glidebryteren?',
          body: [
            'Hver fysikkglidebryter har en rund **?**-knapp. Den åpner en kort forklaring med et lite animert bilde av kraften – prikker som samles, fjærer som strekkes, rader som formes – så du ser hva det gjør før du prøver. Trykk `Esc` eller klikk et annet sted for å lukke.'
          ]
        }
      }
    },
    fingerprint: {
      title: 'Familiefingeravtrykk',
      summary: 'En unik mandala tegnet ut fra formen på familien din.',
      sections: {
        what: {
          title: 'Hva det er',
          body: [
            'Hvert prosjekt får en mandala generert ut fra strukturen sin. Den endrer seg forsiktig etter hvert som familien vokser, og fungerer derfor også som prosjektets omslagsbilde på prosjektsiden.'
          ]
        },
        read: {
          title: 'Slik leser du det',
          body: [
            'Ringene er generasjoner, kronbladene er familier, stjernen teller stamlinjene, rosetten teller parene, glorien spenner over tiårene, og satellittene er separate øyer. Åpne det fra **Prosjekt → Fingeravtrykk** for å laste det ned som bilde.'
          ]
        }
      }
    },

    // ── Gjør det til ditt ──────────────────────────────────────────────────
    lore: {
      title: 'Sagasider',
      summary:
        'Skriv en persons historie som en ekte side — overskrifter, utheving, sitater og lister — med lenker til personene, hendelsene og epokene i den.',
      sections: {
        write: {
          title: 'Skriv en sagaside',
          body: [
            'En sagaside er en egenskap av typen **Sagaside**. Legg den til fra [[traits|egenskapslisten]] i personskjemaet, eller åpne en profil og klikk **Skriv en sagaside** i **Saga**-delen — den første siden oppretter egenskapen for hele prosjektet.',
            'Redigeringen er en rolig skriveflate med forhåndsvisning ved siden av (eller en Skriv / Forhåndsvis-bryter på smale skjermer). Den bruker enkel Markdown: en linje som starter med `#` er en overskrift, `-` starter en liste, `>` et sitat, og verktøylinjen legger inn fet, kursiv, lenker og skillelinjer for deg.'
          ],
          keys: [
            ['Ctrl+B', 'Fet'],
            ['Ctrl+I', 'Kursiv'],
            ['Ctrl+K', 'Nettlenke'],
            ['Ctrl+S', 'Lagre siden'],
            ['Esc', 'Lukk (spør før endringer forkastes)']
          ],
          tips: [
            'Å lagre en side er ett steg du kan angre med `Ctrl+Z`. En side kan romme opptil 100 000 tegn.'
          ]
        },
        links: {
          title: 'Lenk til personer, hendelser og epoker',
          body: [
            'Skriv `[[` hvor som helst på en side, så åpnes en liste over personer, [[chronicle|hendelser og epoker]]. Velg med piltastene og `Enter`: lenken husker hvem den peker på, så den stemmer selv om personen får nytt navn.',
            'Du kan også skrive et navn mellom doble hakeparenteser selv; det matches på navn når siden leses.'
          ],
          tips: [
            'En lenke til noen som er slettet vises gjennomstreket; angre slettingen, så våkner den til live igjen.',
            'Nettlenker må starte med http eller https — alt annet beholder teksten, men mister lenken.'
          ]
        },
        read: {
          title: 'Å lese en side',
          body: [
            'I profilen setter **Saga**-delen siden i boktypografi, med en stor forbokstav på lange sider (en illuminert initial i middelaldertemaet, en penseltegnet i 水墨-blekk).',
            'Lenker er små brikker: hold pekeren over én for å se hvem eller hva det er, klikk for å gå dit — følger du en person, flyr bildet deres inn i deres egen profil. Under siden viser **Nevnt i** hver sagaside og krønikeoppføring som lenker til personen, med setningen som nevner dem.'
          ]
        }
      }
    },
    traits: {
      title: 'Egenskaper',
      summary: 'Bestem nøyaktig hva du registrerer om hver person.',
      sections: {
        what: {
          title: 'Hva egenskaper er',
          body: [
            'En egenskap er et felt — yrke, øyenfarge, hus, rang. Hvert prosjekt har sin egen liste. Alle egenskaper er valgfrie; en **låst** egenskap vises på alle skjemaer, de andre bare hos personer som har dem.'
          ]
        },
        kinds: {
          title: 'Typer egenskaper',
          body: [
            'Egenskaper kan være tekst, ja/nei, et tall, et tallområde, et valg fra en liste, en glidebryter, en dato eller et datoområde. Du velger hva slags egenskap det er når du oppretter den; skjemaet, regnearket og filtrene tilpasser seg.'
          ]
        },
        slots: {
          title: 'Plasser',
          body: [
            'Fem **plasser** — navn, kjønn, fødsel, død og markering — forteller visningene hvilke egenskaper de skal tegne med. Pek en plass mot en annen egenskap for å endre hva grafen viser.'
          ]
        },
        types: {
          title: 'Egenskapstyper',
          body: [
            'Gi egenskaper en **type** (en fritekstetikett som «Utseende» eller «Karriere») for å organisere lange lister. Gruppeadministrasjonen og filtrene i Katalog deles inn etter type.'
          ]
        },
        timeframes: {
          title: 'Egenskaper som endrer seg over tid',
          body: [
            'Noe endrer seg i et liv: et yrke, et hjem, en tittel. Slå på **Angi tidsrom** i egenskapens ⋯-meny (Avansert modus), så får egenskapen en **historikk** – flere perioder, hver med sin verdi og sine år. Åpne ender går fint («fra 1886»), og en periode uten år gjelder «alltid».',
            'Overalt der tid betyr noe, viser Kith verdien **per** året på tidsglideren: navn i grafen endrer seg (og tones over), profilens **Gjennom årene** blar til året, og regnearket viser det årets verdi med en klokke i kolonneoverskriften. Med glideren av ser du den nåværende verdien – den åpne eller siste perioden.'
          ],
          steps: [
            'Åpne skjemaet til en person. Under egenskapen klikker du **historikk**-brikken for å åpne den lille tidslinjen.',
            'Klikk **Legg til periode**, velg verdien og skriv inn årene. Perioden før avsluttes der den nye starter.',
            'Dra i kantene på en periode på linjen for å flytte den i tid, eller velg en kant og bruk piltastene.'
          ],
          tips: [
            'Der to perioder overlapper, gjelder den som starter senest; redigeringen markerer overlappet. År uten periode vises som «—».',
            'I regnearket redigerer du perioden som gjaldt det året når tidsglideren er i bruk ([[sheet|regnearket]]).',
            'Slår du av tidsrom, beholder hver person sin nåværende verdi og resten forsvinner – angre henter det tilbake.',
            'På tidslinjen markerer en liten rute på livslinjen hver endring i et trekk som vises i grafen – hold pekeren over for året og den nye verdien. Mens tidsglideren er i bruk, står det «Etiketter slik de var i …» ved siden av glideren.'
          ]
        },
        reshape: {
          title: 'Endre type, standardverdi, navnerekkefølge',
          body: [
            '**Endre type…** i en egenskaps ⋯-meny konverterer den — tekst ↔ valg, tekst ↔ sagaside, tall ↔ glidebryter ↔ tallområde, dato ↔ datoområde, og tekst → tall der teksten er et tall. Før noe endres ser du alle verdier som ville endres eller gå tapt; konverteringen er ett steg, så Angre setter alt tilbake. En egenskap i en plass tilbyr bare typer plassen godtar.',
            '**Standardverdi…** (låste egenskaper) forhåndsutfyller hver ny person. Skjemaet merker den «standard»; endre eller behold den. Personer som allerede finnes, berøres ikke.',
            'Flere navneegenskaper (fornavn, etternavn…) kan settes i rekkefølge: dra håndtaket på et navnekort i Navn-plassen, eller fokuser håndtaket og bruk piltastene.'
          ]
        }
      }
    },
    tags: {
      title: 'Tagger',
      summary: 'Merkelapper du setter på personer — byggeklossene i grupper.',
      sections: {
        what: {
          title: 'Bruk tagger',
          body: [
            'Legg til tagger i personskjemaet eller ved å dra personer inn i grupper. En tagg har et navn og en farge, og hvem som helst kan ha flere.'
          ]
        },
        types: {
          title: 'Taggtyper',
          body: [
            'Akkurat som egenskaper kan tagger ha en **type** — «Hus», «Fraksjon», «Gren». Nye scener i Grupper kan fylles etter taggtype med ett klikk.'
          ]
        },
        filter: {
          title: 'Tagger overalt',
          body: [
            'Tagger filtrerer Katalog, farger riker på kartet og kan bære en spesialeffekt ([[auras]]) som vises på alle som har taggen.'
          ]
        },
        smart: {
          title: 'Smarte merkelapper',
          body: [
            'En **smart merkelapp** har en regel i stedet for en medlemsliste: «Yrke er en av Smed, Gruvearbeider», «Fødselstiår er 1880-tallet», «I live året 1914», «Generasjon er 3», «Relasjoner omfatter Ektefelle», «Merkelapper omfatter Huset Stark». Knytt vilkårene sammen med **alle** eller **minst ett**. Alle som passer er medlemmer, og medlemskapet oppdateres av seg selv når dataene endres.',
            'Smarte merkelapper virker overalt der merkelapper gjør det — brikker, Gruppe-filteret i Katalogen, Grupper-scener, merkelappklynger og spesialeffekter. De bærer en liten tryllestav; hold over den for å lese regelen i ord. Siden regelen bestemmer, kan en smart merkelapp ikke legges til eller fjernes for hånd.'
          ],
          steps: [
            'Klikk **Smart merkelapp…** under merkelappene i et personskjema, eller i **Administrer**-panelet i Grupper-visningen.',
            'Gi den et navn og legg til vilkår. Stripen viser hvem som passer mens du skriver.',
            'Klikk **Opprett smart merkelapp**. Klikk tryllestaven på en av brikkene for å endre regelen senere.'
          ],
          tips: [
            'Slå på **Følg tidslinjeglideren**, så endrer merkelappen seg med glideren: egenskaper som endrer seg over tid ([[traits#timeframes|tidsrom]]) leses slik de var i gliderens år, og «I live» uten år betyr i live det året.',
            'Hvis en egenskap eller et alternativ et vilkår bruker blir slettet, sier vilkåret fra og passer ingen til du retter det.',
            '**Gjør til vanlig merkelapp** fryser dagens medlemmer til en vanlig merkelapp du redigerer for hånd.'
          ]
        }
      }
    },
    'rel-types': {
      title: 'Relasjonstyper',
      summary: 'Juster de innebygde typene eller finn på dine egne.',
      sections: {
        registry: {
          title: 'Registeret',
          body: [
            'Åpne **Typer** i Relasjoner-visningen. De innebygde typene (forelder, adoptert, ektefelle, søsken, partner, venner, liker, rival, mentor, underordnet) kan få nye navn og farger, men kan ikke slettes. Egendefinerte typer (Avansert-modus) kan være hva som helst — fostbrødre, lensherre og vasall.'
          ]
        },
        weight: {
          title: 'Vekt',
          body: [
            'En types **vekt** (−1 til +1) er hvor sterkt den trekker personer sammen i grafen. Positiv trekker, null er pynt, negativ skyver fra hverandre — rivaler driver bort fra hverandre.'
          ]
        },
        roles: {
          title: 'Roller i treet',
          body: [
            '**Rollen** sier hvordan slektstreoppsettene behandler typen: loddrett (forelder → barn), vannrett (et par) eller ingen. Rettede typer har et navn for hver side, som Mentor og Elev.'
          ]
        }
      }
    },
    'style-studio': {
      title: 'Stilstudioet',
      summary: 'Ett sted for alt utseende: hele appen, og deretter hver visning.',
      sections: {
        layers: {
          title: 'To lag',
          body: [
            'Åpne **Stil** i venstre felt. Det fremste kortet styler **denne visningen**; bak det ligger **Hele appen** med tema, aksentfarge, den felles fargepaletten for kjønn og relasjoner, og profilstilen. Klikk det bakre kortet for å hente det fram.'
          ]
        },
        chapters: {
          title: 'Kapitler og forhåndsvalg',
          body: [
            'Hvert lag er delt inn i kapitler — noder, linjer, etiketter, bakgrunn, effekter … En prikk markerer kapitler du har endret, og hvert kapittel kan tilbakestilles for seg. Ferdige utseender legger på en hel stil med ett klikk.'
          ]
        },
        surfaces: {
          title: 'Underlag: papir, stein, leire, tre',
          body: [
            'Kapitlet **Underlag** i lagene for Graf og Tidslinje legger treet ditt på et materiale: papir, papyrus, silke, bambusstrimler, stein, marmor, skifer, bronse, leire eller tre. Hvert finnes i en lys og en mørk utgave som følger temaet, og de fleste har sin egen kant — en flosset papirkant, et meanderbånd, en utskåret ramme.',
            '**Tekstur** bestemmer hvor tydelig mønsteret er. **Utskjæring** legger noder og linjer inn i underlaget, som om de var hugget eller presset inn. **Ramme** viser eller skjuler kanten. **Temaets standard** gir deg temaets egen bakgrunn tilbake.'
          ],
          tips: [
            'Prøv utseendene **Stele**, **Leirtavle**, **Treskjæring** og **Rull**: hvert velger et underlag med noder, linjer og farger som passer.',
            'Bildeeksport trykkes på det samme underlaget. Ytelsesmodus slår av utskjæring for å holde panoreringen jevn.'
          ]
        },
        picture: {
          title: 'Et bilde under grafen',
          body: [
            'Hver grafscene kan ligge på et eget bilde — et kart, et våpenskjold, et gammelt fotografi. Åpne kapittelet **Underlag** i graflaget og trykk **Velg et bilde…**, eller slipp en bildefil rett på grafen og svar **Bruk som bakgrunn**. Bildet fremkalles som et fotografi og panorerer, zoomer og vippes deretter sammen med treet.',
            '**Dekkevne** og **Blanding** avgjør hvordan det møter grunnen: **Normal** viser det som det er, **Multipliser** mørkner inn i grunnen som blekk på papir, **Mykt lys** legger et mildt lag over, og **Toning** omfarger det så det passer i gjeldende tema. **Lås plasseringen** hindrer at det flyttes ved et uhell.'
          ],
          steps: [
            'Trykk **Tilpass til treet** for å dekke alle i scenen med bildet.',
            'Trykk **Plasser…** for å plassere det for hånd: dra inne i rammen for å flytte, dra et hjørne for å endre størrelse (hold `Shift` for fritt sideforhold), og dra det runde håndtaket for å rotere (hold `Shift` for trinn). Kantene trekkes mot treet mens du flytter; hold `Alt` for å slå det av.',
            'Trykk **Ferdig** eller `Esc` når det sitter.'
          ],
          tips: [
            'Å velge, bytte ut og fjerne bildet er ett angresteg hver, og det samme er hver flytting, størrelsesendring og rotasjon — `Ctrl+Z` setter det tilbake.',
            'Hver scene har sitt eget bilde. Store bilder skaleres ned til 4096 piksler på den lengste siden, og bildeeksport trykker bildet under treet.'
          ]
        },
        sides: {
          title: 'Foreldrelinjer etter side',
          body: [
            'I laget **Hele appen** kan kapittelet **Palett** farge hver linje fra forelder til barn etter forelderens side: farens linjer i én farge, morens i en annen. Som standard følger de to fargene kjønnsfargene i paletten; velg egne farger for å overstyre dem.',
            '**Bleknes mot barnet** lar hver linje gli fra forelderens farge mot den vanlige linjefargen der den når barnet, så du ser en families to sider med ett blikk. Adoptivlinjer får en mykere utgave av samme farge.'
          ],
          tips: [
            'Fokuset **Slektslinje** og grafens tegnforklaring bruker de samme to fargene. Dynamikk-linsen, tidsreiser og tuskpenselen fungerer som før oppå dem.'
          ]
        },
        breath: {
          title: 'Pustende uthevinger',
          body: [
            'En person som er merket som uthevet, har en ring på grafen. Med **Uthevede personer puster** (graflaget, kapittelet **Noder**) sveller ringen og legger seg sakte, med noen sekunders mellomrom, så de du bryr deg om skiller seg ut uten å rope.',
            'Pustingen stanser med redusert bevegelse, i ytelsesmodus og i bildeeksport, og koster ingenting når ingen er uthevet.'
          ]
        },
        search: {
          title: 'Søk i studioet',
          body: [
            'Usikker på hvor en innstilling ligger? Skriv i studioets søkefelt, så hopper det rett til kontrollen.'
          ]
        }
      }
    },
    auras: {
      title: 'Spesialeffekter',
      summary: 'Auraer som bæres av alle med en bestemt tagg eller egenskap.',
      sections: {
        what: {
          title: 'Hva en aura er',
          body: [
            'En aura er en visuell effekt — en glorie, flamme, frost, gnister, krone, storm … — på en persons node, på livslinjen deres på tidslinjen og på linjer mellom to personer som deler den. Nye auraer tennes med en sjokkbølge gjennom generasjonene.'
          ]
        },
        rules: {
          title: 'Auraer for tagger og egenskaper',
          body: [
            'Gi en tagg en aura fra menyen på taggbrikken, eller gi en **egenskap** regler: «Hus er Stark», «Rang mellom 5 og 10», «Er kongelig». Tallegenskaper kan skalere styrken etter verdien eller gli mellom to farger.'
          ]
        },
        pieces: {
          title: 'Topper, sider og understreker',
          body: [
            'I tillegg til ornamentet kan en aura legge til en topp over noden (en stjerne, et sverd, en krone …), sider (vinger, horn, laurbær) og en pyntet understrek under navnet. Hver del velges for seg.'
          ]
        }
      }
    },
    themes: {
      title: 'Temaer og farger',
      summary: 'Lyst, mørkt, 水墨-tusjmaleri og middelalder — pluss din egen aksentfarge.',
      sections: {
        themes: {
          title: 'Fire temaer',
          body: [
            'Bytt mellom lyst og mørkt med sol/måne-knappen. **墨**-seglet slår på tusjtemaet — rispapir og penselkalligrafi — og skjoldet slår på middelaldertemaet, en illuminert kodeks. Alle visninger tegnes på nytt i temaets stil.'
          ]
        },
        accent: {
          title: 'Aksentfarge',
          body: [
            'Velg en aksentfarge under **Innstillinger → Generelt** eller i laget Hele appen i Stilstudioet. Tusj og Middelalder beholder sine egne faste aksentfarger.'
          ]
        },
        icons: {
          title: 'Ikoner og lasting',
          body: [
            'Kapittelet **Ikoner** i Stilstudioet bytter familien av appikoner, og du kan velge lasteanimasjon og om det skal vises tips under lasting.'
          ]
        }
      }
    },
    'name-gen': {
      title: 'Navnegenerator',
      summary: 'Finn på troverdige navn som passer inn i en familie.',
      sections: {
        how: {
          title: 'Kast terningen',
          body: [
            'Klikk terningen ved siden av navnet i personskjemaet. Navnene er oppfunnet, ikke plukket fra en liste, og de tar hensyn til personens kjønn; etternavnet kommer fra foreldrene når det finnes noen.'
          ]
        },
        sources: {
          title: 'Kulturer og tagger',
          body: [
            'Velg en kultur (engelsk, norrøn, romersk, slavisk, keltisk, alvisk, dvergisk, japansk, kinesisk) eller en tagg: da lærer Kith av navnene som allerede finnes i gruppen, så nye medlemmer høres ut som de hører til.'
          ]
        }
      }
    },

    // ── Deling og konto ────────────────────────────────────────────────────
    browse: {
      title: 'Utforsk',
      summary: 'Oppdag trær andre deler — og del dine egne.',
      sections: {
        explore: {
          title: 'Utforsking',
          body: [
            'Åpne **Utforsk** i topplinjen for å søke i fellesskapets trær etter tema, epoke eller skaper, følge skapere og lagre favoritter.'
          ]
        },
        access: {
          title: 'Tilgangsmoduser',
          steps: [
            '**Glasshus** — andre kan se.',
            '**Frøbank** — de kan også laste det ned.',
            '**Podbar** — de kan kopiere det inn i et eget prosjekt.',
            '**Åpen lund** — de kan redigere det sammen med deg.'
          ],
          body: [
            'Velg modus for prosjektet ditt på prosjektsiden, i prosjektets redigeringsdialog.'
          ]
        },
        visit: {
          title: 'Besøk et tre',
          body: [
            '**Åpne treet** lar deg gå rundt i noen andres tre i de ekte visningene uten å endre det. Du kan omorganisere og endre stil under besøket, men ingenting lagres i treet deres. **Tilbake til Utforsk** avslutter besøket.'
          ]
        }
      }
    },
    export: {
      title: 'Eksport',
      summary: 'Bilder av treet ditt og flyttbare prosjektfiler.',
      sections: {
        image: {
          title: 'Eksporter et bilde',
          body: [
            '**Eksporter** i topplinjen lagrer et bilde av den gjeldende visningen — hele eller det som er på skjermen, i størrelsen du velger. Med stjernenoder i grafen kan du også lage en stjernekartplakat.'
          ]
        },
        file: {
          title: 'Prosjektfiler',
          body: [
            '**Prosjekt → Eksporter prosjektfil** lagrer alt som én fil; **Importer prosjektfil** åpner en slik fil som et nytt prosjekt. Se [[projects#files]].'
          ]
        }
      }
    },
    account: {
      title: 'Kontoen din',
      summary: 'Profil, passord, abonnement og forbruk.',
      sections: {
        profile: {
          title: 'Profil og passord',
          body: [
            'Klikk kontobrikken øverst til høyre og velg **Min profil** for å redigere navn og detaljer, bytte passord og se alle prosjektene dine.'
          ]
        },
        plans: {
          title: 'Abonnementer',
          body: [
            'Gratisabonnementet har grenser for personer, prosjekter og bilder; kontomenyen viser hvor mye du har brukt. En oppgradering fjerner aldri en funksjon — den hever grensene og slår av egenreklamen.'
          ]
        }
      }
    },
    settings: {
      title: 'Innstillinger',
      summary: 'Språk, oppførsel og tilgjengelighet.',
      sections: {
        general: {
          title: 'Generelt',
          body: [
            'Tannhjulet i topplinjen åpner Innstillinger: tema, aksentfarge, programmodus, hva en person kalles i dette prosjektet (person, figur, medlem …) og om snarveier med én bokstav er på.'
          ]
        },
        language: {
          title: 'Språk',
          body: [
            'Kith snakker engelsk, norsk, forenklet kinesisk og tradisjonell kinesisk. Bytter du språk, får alt nye etiketter med en gang — også denne håndboken.'
          ]
        },
        access: {
          title: 'Tilgjengelighet',
          body: [
            'Alle verktøy kan nås med tastaturet, menyer åpnes med `Shift+F10`, og lerreter har tekstalternativer for skjermlesere. Kith følger systemets innstilling for redusert bevegelse og demper animasjonene sine.'
          ]
        }
      }
    }
  }
}
