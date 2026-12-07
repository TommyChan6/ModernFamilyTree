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
            '**Rom** — grafen i 3D (Avansert + Labs).'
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
            'Du velger selv hva hjulet skal inneholde — tannhjulet i hjulet åpner oppsettet.'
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
            '`Ctrl`-klikk én person og så en annen (eller høyreklikk → **Spor herfra**, og velg den andre). Den korteste kjeden mellom dem lyser opp med flytende linjer, og et kort viser hvert ledd.',
            'Det fungerer både i grafen og på tidslinjen.'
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
    loops: {
      title: 'Familiesløyfer',
      summary: 'Myke omriss rundt en forelder eller et par og etterkommerne deres.',
      sections: {
        what: {
          title: 'Tegn sløyfer',
          body: [
            'I grafens **Fokus**-panel tegner **Familiesløyfer** et flytende omriss rundt en mor, en far eller et par og barna deres, opptil fire generasjoner ned. Filtrer på døtre eller sønner for å følge én linje, og velg en stil: glorie, lasso, marsj, nordlys, boble eller komet.'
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
