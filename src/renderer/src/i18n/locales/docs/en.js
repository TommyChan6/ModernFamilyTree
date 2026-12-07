// English — the Documentation page (components/docs/). Merged into en.js as
// `docs`. Topic ids + section order live in components/docs/docsCatalog.ts.
// Inline markup: **bold**, `Key` (a key cap), [[topic]] / [[topic#section|text]].
export default {
  page: {
    title: 'Documentation',
    eyebrow: 'The Kith handbook',
    back: 'Back to the app',
    open: 'Documentation',
    openHint: 'Read how every tool works (?)',
    search: 'Search the documentation',
    searchPh: 'Search — try “rename”, “undo” or “timeline”…',
    home: 'All topics',
    homeTitle: 'How can we help?',
    homeLead:
      'Everything Kith can do, explained one tool at a time. Pick a chapter, search, or right-click anything in the app and choose “Learn about…”.',
    youAreIn: 'You were just in',
    readAbout: 'Read about {name}',
    onThisPage: 'On this page',
    related: 'Related topics',
    prev: 'Previous',
    next: 'Next',
    tryIt: 'Try it',
    tryItHint: 'Close the docs and open this tool',
    advanced: 'Advanced + Labs',
    advancedHint: 'Switch Mode to Advanced and turn on Labs in the top bar to see this tool',
    results: '{n} results',
    noResults: 'Nothing matches “{q}”. Try a shorter word.',
    topicCount: '{n} topics',
    minutes: '{n} min read',
    chapters: 'Chapters',
    tips: 'Tip',
    keysTitle: 'Keys',
    copyLink: 'Copy a link to this section',
    copied: 'Section name copied',
    menuToggle: 'Show the table of contents',
    feedback: 'Something unclear or missing? Tell us in Settings → Feedback.',
    feedbackBtn: 'Send feedback'
  },
  chapters: {
    start: {
      title: 'Getting started',
      desc: 'Projects, people, relationships and the basics of moving around.'
    },
    views: {
      title: 'The views',
      desc: 'Graph, Timeline, Groups, Directory, Sheet, Map and the Character creator.'
    },
    insight: {
      title: 'Understanding your family',
      desc: 'Kinship names, connection traces, time travel, chronicles and more.'
    },
    custom: {
      title: 'Make it yours',
      desc: 'Traits, tags, relationship types, the Style Studio, auras and themes.'
    },
    account: {
      title: 'Sharing & account',
      desc: 'Browse community trees, export, your account and settings.'
    }
  },
  topics: {
    // ── Getting started ────────────────────────────────────────────────────
    welcome: {
      title: 'Welcome to Kith',
      summary:
        'A map of the people in your life, real or imagined — and how they connect over time.',
      sections: {
        tour: {
          title: 'A tour of the screen',
          body: [
            'The **top bar** holds your project: the Projects button (with the name of the open project), the **Project** menu, undo and redo, search, export, the program mode and the theme switches.',
            'The **left rail** switches between views — Graph, Directory, Relationships, Timeline, Groups, Map — and holds the **Add person** and **Style** buttons. The **right dock** lists everyone in the project; drag a name from it onto a view.',
            'Everything in the middle is the **workspace**: the view you picked. Every view shows the same people, so an edit in one appears in all of them.'
          ],
          tips: [
            'Not sure what something does? **Right-click it.** Most things in Kith have a menu of what you can do with them, and many end with “Learn about…”, which opens the right page of this handbook.'
          ]
        },
        modes: {
          title: 'Simple, Standard and Advanced',
          body: [
            'The **Mode** picker in the top bar decides how much of the app is shown. **Simple** keeps to family basics, **Standard** adds the everyday tools, and **Advanced** unlocks everything: custom relationship types, fine tuning, and the experimental **Labs** features (the 3D Space layout and the Character creator).',
            'Changing the mode never deletes anything — it only shows or hides tools.'
          ]
        },
        help: {
          title: 'Getting help',
          body: [
            'Press `?` anywhere (outside a text field) to open this handbook, or use the book button in the top bar. Search finds words in every page.',
            'Press `Ctrl+K` to search people and run commands by name — see [[shortcuts]].'
          ]
        }
      }
    },
    projects: {
      title: 'Projects',
      summary:
        'Each family, cast or story lives in its own project. Create, rename, copy and share them.',
      sections: {
        create: {
          title: 'Create and switch projects',
          body: [
            'Click the **Projects** button in the top bar to open your library. **New project** starts an empty one; click a card to open it. The open project’s name always shows on the Projects button.',
            'Each project has its own people, relationships, traits, tags, scenes, maps and chronicle — nothing leaks between them.'
          ]
        },
        rename: {
          title: 'Rename a project',
          body: ['There are three ways to rename a project:'],
          steps: [
            'Open the **Project** menu in the top bar and click the pencil next to the project’s name.',
            'Right-click the **Projects** button in the top bar and choose **Rename project…**.',
            'On the Projects page, right-click a project card (or use its ⋯ menu) and choose **Rename**.'
          ],
          tips: [
            'A name can be up to 120 characters. Renaming is instant and never touches the people inside.'
          ]
        },
        files: {
          title: 'Copy, export and import',
          body: [
            '**Duplicate** (on the Projects page) makes an independent copy — handy before a big reorganisation.',
            '**Project → Export project file** downloads the project as one JSON file: people, relationships, traits, tags, scenes and the chronicle (photos are not included). **Import project file** turns such a file back into a new project, so you can move work between computers or share it with someone.'
          ]
        },
        present: {
          title: 'The “present” year',
          body: [
            'Ages, “alive or not” and the census all need to know what year it is. By default Kith uses the latest year found in your data (the last birth, death or relationship date). For a historical or fantasy project, set your own year under **Project → Present**; clear it to go back to automatic.'
          ]
        }
      }
    },
    people: {
      title: 'People and profiles',
      summary: 'Add people, fill in what you know, and open their profile cards.',
      sections: {
        add: {
          title: 'Add a person',
          body: [
            'Click **Add person** (the ＋ on the left rail) or press `Alt+N`. Only a name is needed — every other detail is optional and can be added later.',
            'To add someone already connected to a person, **right-click that person** in any view and choose **Add relative → Parent / Child / Partner**. The form opens with the relationship already filled in.'
          ]
        },
        form: {
          title: 'The person form',
          body: [
            'The form has a **live preview** of the person’s node on the left and their details on the right. The **slots** at the top (name, gender, birth, death, highlight) are what the views draw with; the list below holds every other trait.',
            'Under **Relationships**, pick a chip such as Parent or Spouse, then search for the other person — or type a new name to create them on the spot. Photos, tags and notes have their own sections.'
          ],
          tips: [
            'The dice beside the name invents a fitting name from the family’s culture and surnames — see [[name-gen]].'
          ]
        },
        profile: {
          title: 'Profiles',
          body: [
            'Double-click a person in any view (or choose **View profile** from their menu) to open their profile card: photos, dates, every trait, their relatives with kinship names, the chronicle events they lived through, and their tags.',
            'Click **Edit** on the card, or choose **Edit…** from the right-click menu, to change anything.'
          ]
        },
        delete: {
          title: 'Delete people',
          body: [
            'Right-click a person and choose **Delete**, or select several on the graph and use the action pane. Their relationships and photos go with them.',
            'Deleting is one undo step: press `Ctrl+Z` (or the toast’s **Undo**) to bring them back exactly as they were.'
          ]
        }
      }
    },
    relationships: {
      title: 'Relationships',
      summary: 'Parents, partners, friends, rivals — every connection between two people.',
      sections: {
        link: {
          title: 'Link two people',
          body: [
            'The quickest way is the person form: open someone with **Edit…**, pick a relationship chip, and choose the other person.',
            'On the graph, select two people (`Shift`-click the second) — the action pane offers every relationship type between them. You can also use the **Link** mode of the action wheel ([[graph-edit#wheel]]).'
          ]
        },
        view: {
          title: 'The Relationships view',
          body: [
            'The Relationships view lists every connection in one searchable table. Right-click a row to edit it, open either person, mark it ended, or delete it.',
            'The **Types** button opens the relationship-type registry, where you can rename types, change their colours and glyphs, or create your own — see [[rel-types]].'
          ]
        },
        ended: {
          title: 'Ended relationships',
          body: [
            'A marriage that ended in divorce, a friendship that cooled: mark the relationship **ended** (from its right-click menu or its editor) and give the year if you know it. When you travel back in time it shows as a dashed ghost after that year.'
          ]
        },
        siblings: {
          title: 'Siblings are worked out for you',
          body: [
            'People who share a parent are siblings automatically — you never need to add a sibling relationship for them. Use an explicit **sibling** link only for exceptions such as step-siblings.'
          ]
        }
      }
    },
    undo: {
      title: 'Undo, redo and saving',
      summary: 'Every change saves itself. Undo walks back edits and arrangements alike.',
      sections: {
        undo: {
          title: 'Undo and redo',
          body: [
            'Press `Ctrl+Z` to undo and `Ctrl+X` (or `Ctrl+Y`, `Ctrl+Shift+Z`) to redo, or use the arrows in the top bar. A small note tells you what was undone.',
            'Undo covers data edits — adding, editing and deleting people, relationships, traits and tags — and is kept per project.'
          ]
        },
        arrange: {
          title: 'Arrangements are undoable too',
          body: [
            'Dragging people on the graph, reshaping a curved line, a layout refresh, an Arrange, moving a lane on the timeline or a group on the Groups view: each is one step on the same undo timeline, so `Ctrl+Z` always reverts the newest thing you did.'
          ]
        },
        save: {
          title: 'Autosave and checkpoints',
          body: [
            'There is no Save button you must remember: data is written as you go. A **checkpoint** is extra — `Ctrl+S` (or **Project → Save**) records the current arrangement, and **Revert** takes you back to it. A dot on the Project button means the arrangement changed since the last checkpoint.'
          ]
        }
      }
    },
    shortcuts: {
      title: 'Keyboard, mouse and menus',
      summary: 'Right-click menus, the command palette and every shortcut in one place.',
      sections: {
        menus: {
          title: 'Right-click menus',
          body: [
            'Right-click people, relationships, groups, scenes, project cards, view buttons — or empty space — to see what you can do there. Menus open where you click and can be driven with the keyboard: arrows to move, `→` to open a submenu, `Enter` to choose, `Esc` to close, or type the first letters of an item.',
            'On a keyboard, `Shift+F10` or the `Menu` key opens the menu for the focused item.'
          ]
        },
        palette: {
          title: 'The command palette',
          body: [
            '`Ctrl+K` (`⌘K` on a Mac) opens a search box for both people and commands. Type part of a name to jump to a person, or a verb like “export” or “timeline” to run a command.'
          ]
        },
        global: {
          title: 'Everywhere',
          keys: [
            ['Ctrl+K', 'Search people and commands'],
            ['Ctrl+S', 'Save a checkpoint'],
            ['Ctrl+Z', 'Undo'],
            ['Ctrl+X · Ctrl+Y', 'Redo'],
            ['Alt+1 … 7', 'Switch view'],
            ['Alt+N', 'Add a person'],
            ['?', 'Open this handbook'],
            ['/', 'Search in the Directory, Relationships and Projects'],
            ['Shift+F10', 'Open the context menu of the focused item'],
            ['Esc', 'Close a menu or dialog']
          ]
        },
        graph: {
          title: 'On the graph',
          keys: [
            ['Hold W · Tab', 'Open the action wheel'],
            ['Shift+click', 'Add a person to the selection'],
            ['Shift+drag', 'Select with a box or lasso'],
            ['Ctrl+click', 'Trace the connection between two people'],
            ['T', 'Tilt the board into perspective'],
            ['Q · E', 'Turn the tilted board'],
            ['Alt+drag', 'Change the tilt and turn']
          ]
        },
        timeline: {
          title: 'On the timeline',
          keys: [
            ['1 … 6', 'Edit tools: add, child, link, event span, retime, delete'],
            ['Shift+← / →', 'Move the selected lives one lane'],
            ['Ctrl+click', 'Trace a connection'],
            ['T · Q · E', 'Tilt and turn']
          ],
          tips: [
            'Single-letter shortcuts can be switched off in Settings → General if they clash with speech input or other assistive tools.'
          ]
        }
      }
    },

    // ── The views ──────────────────────────────────────────────────────────
    graph: {
      title: 'The Graph',
      summary: 'The family as a living web of people and lines you can arrange freely.',
      sections: {
        navigate: {
          title: 'Moving around',
          body: [
            'Drag empty space to pan and scroll to zoom. The minimap in the corner shows where you are in a large tree; click it to jump.',
            'Right-click empty space for **Fit everything**, layout choices, **Refresh layout** and the graph’s style.'
          ]
        },
        select: {
          title: 'Selecting people',
          body: [
            'Click a person to select them: the **action pane** appears with their verbs — details, edit, focus, trace, kinship, pin. Double-click opens their profile.',
            '`Shift`-click adds people to the selection; with exactly two selected, the pane shows how they are related and lets you link them. Right-click a person for the same verbs in a menu, plus **Add relative** and **Delete**.'
          ]
        },
        layouts: {
          title: 'Layouts',
          body: [
            'The bar at the bottom switches how the graph is arranged. Each layout remembers its own arrangement inside the current scene, so switching back returns everything to where you left it.'
          ],
          steps: [
            '**Free** — people stay exactly where you drop them.',
            '**Organic** — a gentle physics simulation pulls relatives together.',
            '**Birth** — up and down is the year of birth, with a year ruler alongside.',
            '**Generations** — a tidy top-down family tree.',
            '**Spotlight** — one main character at the centre, everyone else in rings by how closely they are related.',
            '**Space** — the graph in 3D (Advanced + Labs).'
          ]
        },
        refresh: {
          title: 'Refresh and Arrange',
          body: [
            '**Refresh** lays the current layout out again from scratch. **Arrange** tidies families without moving everyone else: siblings by birth order, couples side by side.',
            'With people selected, both act only on the selection. Both are one undo step.'
          ]
        },
        tilt: {
          title: 'Perspective tilt',
          body: [
            'Press `T` (or the rotate button in the bottom bar) to lay the graph down like a board seen from an angle; `Q` and `E` turn it and `Alt`-drag changes both. Every layout works tilted.'
          ]
        }
      }
    },
    'graph-edit': {
      title: 'Editing on the graph',
      summary: 'The action wheel, edit modes, box selection and pinning.',
      sections: {
        wheel: {
          title: 'The action wheel',
          body: [
            'Hold `W` (or `Tab` with the graph focused) to open a wheel of edit modes around the pointer: delete, add, link as a type, tag, paint, pin and more. Flick toward one and release to pick it. While a mode is on, clicks perform that verb; `Esc` turns it off.',
            'The wheel’s slots are yours to choose — the cog in the wheel opens its configuration.'
          ]
        },
        marquee: {
          title: 'Selecting many at once',
          body: [
            '`Shift`-drag on empty space draws a box (or a lasso — pick in the toolbar). The pane that appears lets you narrow the catch to people or to relationships, change several relationships at once, style the nodes or delete everything caught in one undo step.'
          ]
        },
        pin: {
          title: 'Pinning and node styles',
          body: [
            'In the Organic layout the physics keeps moving people; **Pin** holds a person where they are. The action pane also sets a node’s size and colour for this scene only — handy to make the main characters stand out.'
          ]
        }
      }
    },
    scenes: {
      title: 'Scenes',
      summary: 'Saved arrangements of a view — several takes on the same people.',
      sections: {
        what: {
          title: 'What is a scene?',
          body: [
            'A scene remembers how a view is laid out: positions, the layout type, node styles, which groups are placed. The Graph, Timeline and Groups views each have their own scenes, shown as tabs at the top of the view.',
            'Use scenes to keep several takes side by side — “Whole family”, “Mother’s side”, “The 1920s” — without losing any of them.'
          ]
        },
        manage: {
          title: 'Add, rename and remove',
          body: [
            'The ＋ at the end of the tabs adds a scene. **Right-click a tab** to rename, duplicate or delete it. Deleting a scene never deletes people — only that arrangement.'
          ]
        }
      }
    },
    timeline: {
      title: 'The Timeline',
      summary: 'Every life as a line across the years, with marriages, children and eras.',
      sections: {
        read: {
          title: 'Reading the timeline',
          body: [
            'Each person is a lifeline from birth to death. Couples are tied by a rope; children hang from their parents’ stem; a line that passes under a living life is bridged so you can still follow it. Hover a family line to see who it connects.',
            'Click a life to select it, double-click to open the profile, right-click for its menu.'
          ]
        },
        modes: {
          title: 'Lanes, Sprout and Rivers',
          steps: [
            '**Lanes** — every life keeps its own lane.',
            '**Sprout** — children grow out of their parents’ stem and lanes are reused once their owner is gone: compact and flowing.',
            '**Rivers** — each household is a channel; children are born inside it and leave when they marry or grow up.'
          ]
        },
        edit: {
          title: 'Editing on the timeline',
          body: [
            'The **Edit** rail (keys `1`–`6`) holds tools to add a person, add a child, link two lives, mark an event span, retime a life and delete. Drag a life sideways to move its lane; `Shift+←/→` nudges the selection.',
            'Turn on **Time drag** in the header to drag lives up and down in time — birth and death move together, as one undo step.'
          ]
        },
        camera: {
          title: 'Time warp and tilt',
          body: [
            '**Stretch busy years** widens the axis where many people were born and squeezes the empty centuries. `T` tilts the timeline into perspective like the graph. Both live in the Style Studio’s Timeline chapters too.'
          ]
        }
      }
    },
    groups: {
      title: 'Groups',
      summary: 'Cluster people by their tags — houses, guilds, branches, teams.',
      sections: {
        what: {
          title: 'How groups work',
          body: [
            'A group is a [[tags|tag]] placed on the Groups view. Everyone wearing the tag gathers around it. Drag a person onto a group to give them the tag; drag them out to take it away.'
          ]
        },
        zones: {
          title: 'Rings and Venn',
          body: [
            'Switch the toolbar between **Rings** (each group a disc with its members tethered) and **Venn** (each group a stretchy membrane — groups that share members overlap around them).'
          ]
        },
        manage: {
          title: 'Managing groups',
          body: [
            '**Manage** opens one list of every tag and trait type: rename, recolour, place or remove from the scene, lock, reorder and add effects. Right-click a group on the canvas for the quick version.',
            'A new scene can start pre-filled: pick the tag types you want and every matching group is placed in a ring.'
          ]
        }
      }
    },
    directory: {
      title: 'The Directory',
      summary: 'Everyone as cards — searchable, sortable and shown in a dozen styles.',
      sections: {
        browse: {
          title: 'Finding people',
          body: [
            'Type in the search box (or press `/`) to filter by name. The sort menu orders by name, age, birth and more. Right-click a card for the person’s menu.'
          ]
        },
        filter: {
          title: 'Filters',
          body: [
            'The filter panel narrows by life dates, gender, groups (sectioned by tag type) and any **trait**: choices, yes/no, number ranges or text. Filters combine — a person must match all of them.'
          ]
        },
        mediums: {
          title: 'Viewing modes',
          body: [
            'The mode switch shows the same people as a grid, a wheel, a fan or a deck of cards, a honeycomb **Hive**, a **Reel**, an editable **Sheet** ([[sheet]]) — and, behind the gallery, showcase styles like Roster, Codex, Evidence board, Elements, Ranks and Bubbles.'
          ]
        }
      }
    },
    sheet: {
      title: 'Sheet mode',
      summary: 'Edit everyone like a spreadsheet: type, paste, fill down and sort.',
      sections: {
        edit: {
          title: 'Editing cells',
          body: [
            'Every trait is a column. Click a cell and type, or press `Enter` to open its editor; arrow keys move between cells. Each edit is saved at once and can be undone.'
          ]
        },
        paste: {
          title: 'Paste from a spreadsheet',
          body: [
            'Copy a block from Excel or Google Sheets and paste it into the sheet. Rows past the end become new people — the fastest way to bring a list into Kith. **Fill down** copies a value into the cells below.'
          ]
        },
        columns: {
          title: 'Columns',
          body: [
            'Sort by clicking a header, drag its edge to resize, hide columns you don’t need, or add a new trait as a column. The layout is remembered per project.'
          ]
        }
      }
    },
    map: {
      title: 'Maps',
      summary: 'Draw the world your family lived in, and watch them travel through it.',
      sections: {
        make: {
          title: 'Making a map',
          body: [
            'Generate a world to start from or draw your own: terrain, realms (which can follow a tag), roads, rivers, borders, places and labels. Pick a style — parchment, fantasy, ink, high-tech or atlas.',
            'Select a line or area to see its handles: drag a midpoint to add a corner, `Alt`-click a corner to remove it. Right-click anything on the map for its menu.'
          ]
        },
        people: {
          title: 'People on the map',
          body: [
            'Open the map’s **People** drawer and drag someone onto the map to place their token. Move a token at a given year to record a stop on their journey — the map then animates their travels.'
          ]
        },
        time: {
          title: 'Time on the map',
          body: [
            'Features and events can have a from/to year. Scrub or play the time bar to see borders change and people move. Chronicle events that name a place on the map flare there as they happen.'
          ]
        },
        tools: {
          title: 'Handy tools',
          keys: [
            ['Ctrl+F', 'Find a place or feature'],
            ['U', 'Ruler'],
            ['?', 'The map’s own cheat sheet'],
            ['Alt', 'Hold to turn off snapping while drawing']
          ]
        }
      }
    },
    character: {
      title: 'The Character creator',
      summary: 'Design a look for each person — in 2D art styles or as a 3D model.',
      sections: {
        create: {
          title: 'Creating a look',
          body: [
            'The Character view appears in **Advanced** mode with **Labs** on. Pick a person and an art style, then change parts, colours and proportions. **Set as portrait** uses the result as their photo.',
            'Children can inherit looks from their parents, mixed like genes.'
          ]
        },
        styles: {
          title: 'Styles and 3D',
          body: [
            'The 2D styles are anime, realistic, simple and cartoon. The **3D** style is a full character studio: face and body sliders, skin, hair, outfits and lighting presets — drag points on the face to sculpt directly.'
          ]
        }
      }
    },

    // ── Understanding your family ──────────────────────────────────────────
    kinship: {
      title: 'Kinship',
      summary: 'What everyone is to everyone: names, shared DNA and the family’s structure.',
      sections: {
        lens: {
          title: 'The kinship lens',
          body: [
            'Open the kinship pane from the graph header (or a person’s menu → **Kinship lens**) and pick a person: everyone else is labelled with what they are to them — aunt, second cousin once removed, sister-in-law…'
          ]
        },
        walk: {
          title: 'Walk and insights',
          body: [
            '**Walk** steps through the family link by link from one person. **Insights** finds the linchpins (people whose removal would split the family), the founders, and couples who were already related. There is a quiz too.'
          ]
        },
        names: {
          title: 'Naming languages',
          body: [
            'Kinship names come in English, Norwegian, Simplified and Traditional Chinese. Chinese naming follows the real system — 堂/表, 伯/叔 by age — and the choice is separate from the app language.'
          ]
        },
        dna: {
          title: 'Shared DNA',
          body: [
            'For blood relatives Kith estimates the expected share of DNA and shows it on the trace card and the bloodline meter. Only parent–child links count; adoption makes legal kin, not blood.'
          ]
        }
      }
    },
    trace: {
      title: 'Connection trace',
      summary: 'How are these two people connected? Follow the chain.',
      sections: {
        how: {
          title: 'Tracing',
          body: [
            '`Ctrl`-click one person and then another (or right-click → **Trace from here**, then pick the second). The shortest chain between them lights up with flowing lines, and a card lists every hop.',
            'It works on the graph and the timeline.'
          ]
        },
        read: {
          title: 'Reading the card',
          body: [
            'The card names the relationship (“third cousin”), shows the arch through their common ancestor and, for blood relatives, the shared DNA. Click a step to jump to that person.'
          ]
        }
      }
    },
    'time-travel': {
      title: 'Time travel and census',
      summary: 'Scrub through the years and watch the family change.',
      sections: {
        slider: {
          title: 'The Time slider',
          body: [
            'On the Graph and Timeline, the Time slider sets the year you are looking at. People not yet born fade away, the dead dim, and ended relationships become dashed ghosts. Press play to watch the years roll by.'
          ]
        },
        census: {
          title: 'The census',
          body: [
            'The people button on the slider opens a live census of the year: how many were alive, couples, average age, births and deaths of the decade, the generations alive, the oldest person — and an age pyramid. Click its chart to travel to that year.'
          ]
        }
      }
    },
    chronicle: {
      title: 'The Chronicle',
      summary: 'Eras and story events that give the family its history.',
      sections: {
        eras: {
          title: 'Eras',
          body: [
            'An era is a named span of years — a war, a reign, “the farm years”. Add your own or a preset pack (world history, generations, centuries, fantasy ages).'
          ]
        },
        events: {
          title: 'Events',
          body: [
            'A story event has a date or span, a kind, an importance and a cast of people. It appears in the profile of everyone in its cast.'
          ]
        },
        where: {
          title: 'Where it shows',
          body: [
            'Turn on the chronicle (the scroll button) on the Timeline or Graph to draw eras as bands and events as pills. The Time slider shows the current era, and events that name a map place flare on the map.'
          ]
        }
      }
    },
    dynamics: {
      title: 'Relationship dynamics',
      summary: 'How warm or cold each bond feels — and how strongly.',
      sections: {
        feeling: {
          title: 'Feeling and intensity',
          body: [
            'Every relationship type has a default **feeling** from cold to warm (a rivalry is cold, a marriage warm). Any single relationship can override it and set its own **intensity**.'
          ]
        },
        lens: {
          title: 'The Dynamics lens',
          body: [
            'Switch on **Dynamics** in the graph’s Relationships pane to recolour every line from cold to warm, size it by intensity and ring each person by their overall temperature.'
          ]
        }
      }
    },
    loops: {
      title: 'Family loops',
      summary: 'Soft outlines around a parent or couple and their descendants.',
      sections: {
        what: {
          title: 'Drawing loops',
          body: [
            'In the graph’s **Focus** pane, **Family loops** draws a flowing outline around a mother, father or couple and their children, up to four generations down. Filter to daughters or sons to follow a single line, and choose a style: halo, lasso, marching ants, aurora, bubble or comet.'
          ]
        }
      }
    },
    fingerprint: {
      title: 'Family fingerprint',
      summary: 'A unique mandala drawn from the shape of your family.',
      sections: {
        what: {
          title: 'What it is',
          body: [
            'Every project gets a mandala generated from its structure. It changes gently as the family grows, so it doubles as the project’s cover art on the Projects page.'
          ]
        },
        read: {
          title: 'Reading it',
          body: [
            'Rings are generations, petals are families, the star counts founding lines, the rosette counts couples, the halo spans the decades and satellites are separate islands. Open it from **Project → Fingerprint** to download it as a picture.'
          ]
        }
      }
    },

    // ── Make it yours ──────────────────────────────────────────────────────
    traits: {
      title: 'Traits',
      summary: 'Define exactly what you record about each person.',
      sections: {
        what: {
          title: 'What traits are',
          body: [
            'A trait is a field — occupation, eye colour, house, rank. Each project has its own list. Every trait is optional; a **locked** trait shows on every form, others only on people who have them.'
          ]
        },
        kinds: {
          title: 'Kinds of trait',
          body: [
            'Traits can be text, yes/no, a number, a number range, a choice from a list, a slider, a date or a date range. Pick the kind when you create the trait; the form, the sheet and the filters adapt to it.'
          ]
        },
        slots: {
          title: 'Slots',
          body: [
            'Five **slots** — name, gender, birth, death and highlight — tell the views which traits to draw with. Point a slot at a different trait to change what the graph shows.'
          ]
        },
        types: {
          title: 'Trait types',
          body: [
            'Give traits a **type** (a free-text label such as “Appearance” or “Career”) to organise long lists. The Groups manager and the Directory filters section by type.'
          ]
        }
      }
    },
    tags: {
      title: 'Tags',
      summary: 'Labels you put on people — the building blocks of groups.',
      sections: {
        what: {
          title: 'Using tags',
          body: [
            'Add tags in the person form or by dragging people onto groups. A tag has a name and a colour, and anyone can wear several.'
          ]
        },
        types: {
          title: 'Tag types',
          body: [
            'Like traits, tags can have a **type** — “House”, “Faction”, “Branch”. New Groups scenes can be filled by tag type in one click.'
          ]
        },
        filter: {
          title: 'Tags everywhere',
          body: [
            'Tags filter the Directory, colour realms on the map and can wear a special effect ([[auras]]) that shows on everyone who has the tag.'
          ]
        }
      }
    },
    'rel-types': {
      title: 'Relationship types',
      summary: 'Tune the built-in types or invent your own.',
      sections: {
        registry: {
          title: 'The registry',
          body: [
            'Open **Types** in the Relationships view. The built-in types (parent, adopted, spouse, sibling, partner, friends, likes, rival, mentor, subordinate) can be relabelled and recoloured but not deleted. Custom types (Advanced mode) can be anything — sworn brothers, liege and vassal.'
          ]
        },
        weight: {
          title: 'Weight',
          body: [
            'A type’s **weight** (−1 to +1) is how strongly it pulls people together on the graph. Positive pulls, zero is decorative, negative pushes apart — rivals drift away from each other.'
          ]
        },
        roles: {
          title: 'Roles in the tree',
          body: [
            'The **role** says how the family-tree layouts treat the type: vertical (parent → child), horizontal (a couple) or none. Directed types have a name for each side, like Mentor and Student.'
          ]
        }
      }
    },
    'style-studio': {
      title: 'The Style Studio',
      summary: 'One place for every look: the whole app, then each view.',
      sections: {
        layers: {
          title: 'Two layers',
          body: [
            'Open **Style** on the left rail. The front card styles the **current view**; behind it, **Whole app** holds the theme, accent, the shared colour palette for genders and relationships, and the profile style. Click the back card to bring it forward.'
          ]
        },
        chapters: {
          title: 'Chapters and presets',
          body: [
            'Each layer is split into chapters — nodes, lines, labels, background, effects… A dot marks chapters you have changed, and each chapter can be reset on its own. One-click looks apply a whole style at once.'
          ]
        },
        search: {
          title: 'Search the studio',
          body: [
            'Not sure where a setting lives? Type in the studio’s search box and it jumps to the control.'
          ]
        }
      }
    },
    auras: {
      title: 'Auras',
      summary: 'Special effects worn by everyone with a tag or a trait.',
      sections: {
        what: {
          title: 'What an aura is',
          body: [
            'An aura is a visual effect — a halo, flame, frost, sparkle, crown, storm… — on a person’s node, on their timeline lifeline and on lines between two people who share it. Newly assigned auras ignite with a shockwave through the generations.'
          ]
        },
        rules: {
          title: 'Tag and trait auras',
          body: [
            'Give a tag an aura from its chip’s menu, or give a **trait** rules: “House is Stark”, “Rank between 5 and 10”, “Is royal”. Number traits can scale the strength with the value or ramp between two colours.'
          ]
        },
        pieces: {
          title: 'Crests, sides and underlines',
          body: [
            'Beyond the ornament, an aura can add a crest above the node (a star, a sword, a crown…), sides (wings, horns, laurels) and a decorated name underline. Each piece is chosen separately.'
          ]
        }
      }
    },
    themes: {
      title: 'Themes and colour',
      summary: 'Light, dark, 水墨 Ink and Medieval — plus your own accent.',
      sections: {
        themes: {
          title: 'Four themes',
          body: [
            'Switch between light and dark with the sun/moon button. The **墨** seal turns on the Ink theme — rice paper and brush calligraphy — and the shield turns on the Medieval theme, an illuminated codex. Every view redraws in the theme’s style.'
          ]
        },
        accent: {
          title: 'Accent colour',
          body: [
            'Pick an accent in **Settings → General** or the Style Studio’s Whole app layer. Ink and Medieval keep their own fixed accents.'
          ]
        },
        icons: {
          title: 'Icons and loading',
          body: [
            'The Style Studio’s **Icons** chapter switches the family of app icons, and you can choose the loading animation and whether loading tips show.'
          ]
        }
      }
    },
    'name-gen': {
      title: 'Name generator',
      summary: 'Invent believable names that fit a family.',
      sections: {
        how: {
          title: 'Rolling a name',
          body: [
            'Click the dice beside the name in the person form. Names are invented, not picked from a list, and they respect the person’s gender; the surname comes from the parents when there are some.'
          ]
        },
        sources: {
          title: 'Cultures and tags',
          body: [
            'Choose a culture (English, Norse, Roman, Slavic, Celtic, Elvish, Dwarven, Japanese, Chinese) or a tag: Kith then learns from that group’s existing names, so new members sound like they belong.'
          ]
        }
      }
    },

    // ── Sharing & account ──────────────────────────────────────────────────
    browse: {
      title: 'Browse',
      summary: 'Discover trees other people share — and share your own.',
      sections: {
        explore: {
          title: 'Exploring',
          body: [
            'Open **Browse** in the top bar to search community trees by topic, era or creator, follow creators and save favourites.'
          ]
        },
        access: {
          title: 'Access modes',
          steps: [
            '**Glasshouse** — others can look.',
            '**Seedbank** — they can also download it.',
            '**Graft** — they can copy it into a project of their own.',
            '**Grove** — they can edit it with you.'
          ],
          body: ['Set your project’s mode on the Projects page, in the project’s edit dialog.']
        },
        visit: {
          title: 'Visiting a tree',
          body: [
            '**Open tree** lets you walk around someone’s tree in the real views without changing it. You can rearrange and restyle during the visit, but nothing is saved to their tree. **Back to Browse** ends the visit.'
          ]
        }
      }
    },
    export: {
      title: 'Exporting',
      summary: 'Pictures of your tree and portable project files.',
      sections: {
        image: {
          title: 'Export an image',
          body: [
            '**Export** in the top bar saves a picture of the current view — the whole thing or what is on screen, at the size you choose. With star nodes on the graph you can also make a star-chart poster.'
          ]
        },
        file: {
          title: 'Project files',
          body: [
            '**Project → Export project file** saves everything as one file; **Import project file** opens such a file as a new project. See [[projects#files]].'
          ]
        }
      }
    },
    account: {
      title: 'Your account',
      summary: 'Profile, password, plan and usage.',
      sections: {
        profile: {
          title: 'Profile and password',
          body: [
            'Click your account chip in the top right and choose **My profile** to edit your name and details, change your password and see all your projects.'
          ]
        },
        plans: {
          title: 'Plans',
          body: [
            'The free plan has limits on people, projects and photos; the account menu shows how much you have used. Upgrading never removes a feature — it raises the limits and turns off the house ads.'
          ]
        }
      }
    },
    settings: {
      title: 'Settings',
      summary: 'Language, behaviour and accessibility.',
      sections: {
        general: {
          title: 'General',
          body: [
            'The cog in the top bar opens Settings: theme, accent colour, program mode, what a person is called in this project (person, character, member…) and whether single-letter shortcuts are on.'
          ]
        },
        language: {
          title: 'Language',
          body: [
            'Kith speaks English, Norwegian, Simplified Chinese and Traditional Chinese. Changing it relabels everything at once — including this handbook.'
          ]
        },
        access: {
          title: 'Accessibility',
          body: [
            'Every tool can be reached with the keyboard, menus open with `Shift+F10`, and canvases have text alternatives for screen readers. Kith follows your system’s reduced-motion setting and calms its animations.'
          ]
        }
      }
    }
  }
}
