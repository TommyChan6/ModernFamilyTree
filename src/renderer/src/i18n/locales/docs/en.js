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
        },
        folders: {
          title: 'Organise people into folders',
          body: [
            'The **Directory** tab of the right-hand panel can sort everyone into folders — families, factions, chapters, whatever helps you find people again. A person sits in one folder at a time; anyone in no folder is listed under **Unfiled**.',
            'Folders are only for organising: moving someone between folders never changes their relationships, their tags or where they stand on the canvases.'
          ],
          steps: [
            'Click the **New folder** button at the top of the Directory tab and give the folder a name.',
            '**Drag** people onto a folder to file them. `Ctrl`-click or `Shift`-click to pick several first, then drag any one of them.',
            'Drag a folder onto another folder to nest it, or onto the top or bottom edge of a folder to change the order.',
            'No dragging needed: right-click a person in any view and choose **Move to folder**.'
          ],
          tips: [
            'A small eye icon on a row means that person is on the graph right now — time travel takes people born later off it. The funnel button at the top shows everyone, only those on the graph, or only those off it.',
            'Right-click a folder (or use its menu button) to rename it, give it a colour, add a new person straight into it, select everyone in it, or delete it. Deleting a folder never deletes people — they move up a level.',
            'A search in the Directory opens every folder with a match; a folder whose name matches shows everything in it.',
            'Each folder change is one undo step: press `Ctrl+Z` to take it back. Which folders are open is remembered on this device only.'
          ],
          keys: [
            ['→ · ←', 'Open or close the focused folder'],
            ['F2', 'Rename the focused folder'],
            ['Delete', 'Delete the focused folder'],
            ['Shift+F10', 'Open the menu of the focused person or folder']
          ]
        }
      }
    },
    media: {
      title: 'Media: voices, films and letters',
      summary:
        'Attach audio recordings, video clips and PDF documents to a person, and play them inside the app.',
      sections: {
        attach: {
          title: 'Attach a file',
          body: [
            'Each person can carry **recordings** (mp3, m4a, wav, ogg, flac…), **films** (mp4, webm, mov…) and **documents** (PDF — scanned letters, certificates, records).'
          ],
          steps: [
            'Open the profile and use **Attach a voice, a film or a letter** in the **Media** section — or simply drop files onto the profile.',
            'In the [[people#form|person form]], the **Attachments** list under the images does the same.',
            'Several files can be picked or dropped at once; each one becomes its own attachment.'
          ]
        },
        play: {
          title: 'Play and read',
          body: [
            'A recording’s tile shows its waveform: press its round play button and the wave fills with your accent colour as it plays. Click any tile to open the **viewer** — a large waveform you can click or drag to move through, the film player, or the PDF, which unfolds like a letter in the built-in reader.',
            'Only one thing plays at a time: starting another recording pauses the last.'
          ],
          keys: [
            ['Space', 'Play or pause'],
            ['← →', 'Seek 5 seconds (Shift: 15)'],
            ['Page Up / Page Down', 'Previous / next attachment'],
            ['Esc', 'Close the viewer']
          ]
        },
        manage: {
          title: 'Titles, dates and notes',
          body: [
            'In the viewer, **Edit details** sets a title, the year it was recorded or written, a note, and an optional link to a [[chronicle|story event]]. Attachments are listed oldest first.',
            'Deleting an attachment can be undone (`Ctrl+Z`) — the file is kept until nothing can bring it back.'
          ],
          tips: [
            'If a file’s format can’t be played here, the desktop app offers **Open in default app**; on the web, **Download** it.'
          ]
        },
        storage: {
          title: 'Where files are kept',
          body: [
            'On the desktop app files are copied into the app’s own data folder; in the browser they are stored on this device. Each file may be up to 200 MB, and your plan sets how many files and how much space you can use (see [[account#plans|Plans]]).',
            'Project files and shared trees carry the titles, dates and notes of attachments but **not the files themselves** — an attachment whose file isn’t on this device shows as **File missing**. Duplicating a project shares the files with the copy.'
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
            '**Fan** — a classic genealogy fan chart: one person at the hub, their ancestors on arcs around them.',
            '**Space** — the graph in 3D (Advanced + Labs).'
          ]
        },
        fan: {
          title: 'Fan chart',
          body: [
            'The **Fan** layout puts one person at the hub and spreads their ancestors on arcs: parents on the first ring, grandparents on the second, great-grandparents on the third — the father’s line on the left, the mother’s on the right, each half tinted in its own colour. Generation names run along the arcs.',
            'The strip at the top says whose fan it is. Click the name to choose someone else (or right-click a person → **Centre the fan chart here**) and everyone glides round the new hub. **180°**, **270°** and **360°** open the fan wider; the fork button fans the descendants out below (a bow-tie); the fold button switches between compact wedges and classic equal slots.'
          ],
          tips: [
            'A dashed circle is a parent nobody has recorded yet — click it to add one. An ancestor who appears twice (cousins who married) stands in one place; the other slot shows an echo that points to them.',
            'Everyone who is neither an ancestor nor a descendant waits, dimmed, on the faint orbits outside the fan.'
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
        },
        lanes: {
          title: 'Lanes',
          body: [
            'Lanes stand everyone in neat columns, like the lanes on the [[timeline#modes|Timeline]]. Turn them on with `L` or the columns button in the bottom bar; they work in the Free, Birth and Generations layouts, and each layout of each scene remembers its own setting.',
            'People share a lane when they don’t overlap — a grandparent and a grandchild can stand in one column. Drop someone onto an occupied spot and whoever stands there slides one lane aside; the push stops at the first free lane, so nobody else moves.'
          ],
          steps: [
            'Press `L` (or open the columns button and tick **Lanes**). Everyone glides onto the nearest free lane, keeping their left-to-right order.',
            'Drag a person. The lane under them lights up and the people in the way move aside before you let go.',
            'Drop on the left half of a lane to push its people right, on the right half to push them left. Hold `Shift` while dropping to open a whole new lane instead — or tick **Always open a new lane** in the columns menu to make that the default (then `Shift` pushes).'
          ],
          tips: [
            'The columns button also sets the lane width and **Close gaps** removes empty lanes. Each of these, and turning lanes on or off, is one undo step.',
            'Refresh, Arrange and new people all land on lanes while they’re on.',
            'Turning lanes off puts everyone back where they stood before you turned them on (in Birth and Generations only the columns go back). Tick **Keep positions** in the columns menu to leave everyone in their lane instead.'
          ],
          keys: [
            ['L', 'Lanes on / off'],
            ['Shift', 'While dropping: insert a new lane']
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
            'The wheel’s slots are yours to choose — the cog in the wheel opens its configuration.',
            'The Timeline and Groups views have a wheel of their own, with their own modes — see [[timeline#wheel|the timeline’s wheel]] and [[groups#wheel|the groups wheel]].'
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
        },
        shape: {
          title: 'Shaping lines with break points',
          body: [
            'Any line on the graph can be bent by hand. Pick **Shape lines** (the pen in the Edit pill, or put it on the action wheel) and hover a line: it lights up and a small **+** shows where a point would go. Click to add a point and drag it — the line now runs through it, whatever line type the graph uses.',
            'A point is either a **smooth** bend or a **corner**. Double-click a point to switch; the line morphs between the two. Corners keep a tiny rounded fillet so elbows look drawn, not jagged.'
          ],
          steps: [
            'Drag a point to move it. It snaps to horizontal, vertical and 45° runs and lines up with its neighbours and with the people on screen — dashed guides show what it caught. Hold `Alt` while dragging to place it freely.',
            'Remove a point with `Alt`-click, or select it and press `Delete`. Right-click a point or a line for **Make corner**, **Make smooth**, **Straighten line** and **Reset shape**.',
            'Points follow both people when they move, belong to the scene, and every gesture is one step for `Ctrl+Z`. Select a shaped line outside the mode and its points can still be dragged.'
          ],
          tips: [
            'A line holds up to 24 points. Shapes are kept per scene, so another scene can tell the same story with straight lines.'
          ],
          keys: [
            ['Double-click', 'A point: corner ↔ smooth'],
            ['Alt+click', 'Remove a point'],
            ['Delete', 'Remove the selected point'],
            ['Arrow keys', 'Nudge the selected point (Shift: 10×)'],
            ['Alt (while dragging)', 'No snapping']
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
        wheel: {
          title: 'The timeline’s action wheel',
          body: [
            'Hold `W` (or `Tab` after clicking the timeline) to open the same wheel as on the graph, filled with the timeline’s tools. Flick toward one and release: picking **Add**, **Child**, **Link**, **Event**, **Retime** or **Delete** lights the same tool on the Edit rail, so the wheel, the rail and keys `1`–`6` always agree.',
            'The wheel also holds verbs the rail doesn’t: **Trace** (click two lives to light the chain between them), **Kinship lens** (see the family through the selected life’s eyes), **Time drag** and **Select**. A quick tap of the key, or `Esc`, leaves the running tool.'
          ],
          tips: [
            'The cog after the Edit rail, or `C` while the wheel is open, lets you choose what each of the eight directions does. The layout is saved per project.'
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
        },
        wheel: {
          title: 'The groups action wheel',
          body: [
            'Hold `W` (or `Tab` after clicking the canvas) to open the action wheel with the Groups modes. While a mode is on, clicks do its job and dragging only pans: **Add** a person (click inside a group and they join it), **Add to group** (click a person, then a group), **Remove from group**, **New group** where you click, **Place** or **Take off scene**, **Recolour**, **Edit group** and **Delete** (click twice to confirm).',
            'A mode can also toggle one particular group: click people to put them in it or take them out. The same modes sit on the **Edit** rail in the toolbar; `Esc` or a quick tap of the key leaves the mode.'
          ],
          tips: [
            'Press `C` while the wheel is open, or the cog on the Edit rail, to choose the eight directions. The layout is saved per project.'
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
            '`Ctrl`-click one person and then another, or press **Trace** in the action pane (right-click → **Trace connection to…**) and pick the second person. The shortest chain between them lights up with flowing lines, and a card lists every hop.',
            'It works on the graph and the timeline.'
          ]
        },
        picker: {
          title: 'Choosing the second person',
          body: [
            'After **Trace**, a card asks “From … to…” with a search box: type a few letters, move with the arrow keys and press `Enter`. `Esc` cancels. The camera glides so the whole chain is in view.',
            '`Ctrl`-clicking someone on the canvas still works while the card is open. From the Directory or any other list, **Trace connection to…** opens the graph with the card ready.'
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
    calendars: {
      title: 'Calendars',
      summary: 'Your world’s own way of counting time — months, eras and all.',
      sections: {
        create: {
          title: 'Make a calendar',
          body: [
            'Open **Calendars…** from the Project menu (or the command palette). Start from a ready-made reckoning — a 360-day fantasy year, a thirteen-tide lunar year, a year with festival days outside the months, a sci-fi standard cycle — or a blank one.',
            'Name the units (year, month, day — or cycle, phase, rotation), list the months with their lengths, mark festival days that sit outside the months, and add a leap rule. The almanac wheel above re-lays as you edit.'
          ]
        },
        eras: {
          title: 'Eras and the anchor',
          body: [
            'An era gives years a mark: **304 AF**. An era that counts down numbers years backwards from its start, so **1 BL** is the year before **1 AL**. Year 0 and negative years are ordinary years underneath.',
            'The **anchor** ties your calendar to a Gregorian day. It lets projects that mix calendars sort, age and line up on one Timeline — pick any day that suits your story.'
          ]
        },
        dates: {
          title: 'Dates in a calendar',
          body: [
            'Once a project has a calendar, every date field speaks it: pick an era, type the year, choose a month by name and a day. The small calendar chip on a date converts it — the same day, counted another way.',
            'A **Calendar date** trait is pinned to one calendar. Birth and death can use one too.'
          ],
          tips: [
            'Type a date under **Try a date** in the editor to see it in every other calendar at once.'
          ]
        },
        display: {
          title: 'Showing dates',
          body: [
            'Choose which calendar the project shows its dates in — in the editor or with the calendar chip on the Timeline. The Timeline’s year axis re-labels itself (nothing moves), and profiles, life labels and the Time slider follow.'
          ]
        },
        delete: {
          title: 'Deleting a calendar',
          body: [
            'A calendar nobody uses is simply deleted. If dates still use it, they are converted to Gregorian first — the same days — in one step you can undo. A date whose calendar is missing shows its raw numbers with a small warning.'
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
    sources: {
      title: 'Sources and confidence',
      summary: 'Say where each fact came from, and how sure you are of it.',
      sections: {
        cite: {
          title: 'Citing a source',
          body: [
            'Every trait value and every relationship has a small **quote-mark** button beside it — in the person form, on the profile and in the [[relationships]] view. Open it to tick the sources a fact comes from, or type a title to create a new source and cite it in one go.',
            'Cited facts carry little numbered chips. Hover one to see the source card; click it to open the source in the library. The profile lists every source it cites at the bottom, numbered like footnotes.'
          ],
          tips: [
            'A fact can have a confidence without a source, or sources without a confidence — use whichever you know.'
          ]
        },
        confidence: {
          title: 'How sure are you?',
          body: [
            'The same popover sets a confidence in four steps: **Certain**, **Probable**, **Possible** and **Speculative**. Certain is the default and draws nothing special.',
            'Uncertain values get a small ≈ mark on the profile; uncertain bonds are drawn **dotted** on the graph — sparser and fainter the less sure they are. Ended bonds stay dashed, so the two never look alike.'
          ]
        },
        library: {
          title: 'The Sources library',
          body: [
            'The library keeps the project’s sources in one place: title, kind (census, church record, letter, interview, website, book…), author, date, where it is held, a link, a note and how reliable it is (**primary**, **secondary** or **derivative**). Each source shows how often it is cited and lists who cites it.',
            'Open it from a profile, from the person form, or with `Ctrl+K` and “Sources”. Deleting a source removes its citations everywhere in one undoable step; the facts themselves stay.'
          ]
        },
        lens: {
          title: 'The Certainty lens',
          body: [
            'Switch on **Certainty** in the graph’s Relationships pane (or from the command palette). Solid facts stay crisp; uncertain bonds dissolve into stippled dots in their step’s colour, and people with an uncertain fact are ringed. The change ripples outward from the selected person.',
            'A small key lists the four steps and how many bonds sit on each.'
          ]
        },
        timeline: {
          title: 'On the timeline',
          body: [
            'An uncertain birth or death date **feathers** that end of the lifeline into fading beads. Uncertain marriages dot their rope, and uncertain parentage dots the child’s branch.'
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
            'In the graph’s **Focus** pane, **Family loops** draws a flowing outline around a mother, father or couple and their children, up to four generations down. Filter to daughters or sons to follow a single line, and choose a style: halo, haze, watercolour, lasso, marching ants, dotted, aurora, bubble or comet.'
          ]
        },
        look: {
          title: 'Shapes and fine-tuning',
          body: [
            '**Shape** decides the outline itself, whatever the style: **Round** is a soft blob, **Square** wraps everyone in boxes joined like a family-tree chart, and **Cloud** gives the rim little scalloped bumps.',
            'Under **Fine-tune**, a live preview shows a parent and two children as you drag. **Line** sets how thick the loop is drawn (for Haze it sets the softness, for Dotted the bead size), **Room** sets the space between each person and the loop, and **Waist** sets how thin or thick the loop runs between two people. **Reset** brings all three back.'
          ]
        }
      }
    },
    anomalies: {
      title: 'Anomalies',
      summary: 'Special statuses that bend a life: shared souls, time travel, possession, rebirth.',
      sections: {
        what: {
          title: 'What an anomaly is',
          body: [
            'An **anomaly** gives one or more people a special status that ordinary relationships can’t describe. It is drawn as living effects around them on the [[graph]] and the [[timeline]], shown as a badge in the Directory roster and listed in each profile under **Special status**.',
            'An anomaly never changes the people themselves: delete it and they stay exactly as they were.'
          ]
        },
        kinds: {
          title: 'The eight kinds',
          body: [
            '**One soul, two bodies** (2–6 people): a breathing membrane joins the bodies and two sparks race along a figure-eight between them.',
            '**Time traveller** (1 person, with jumps): a clock ring sweeps around them. Each jump has a year it leaves and a year it lands, and may run backwards.',
            '**Soul in another body** (2 people, soul first): a ghostly stream flows from the soul into the vessel, which wears a ghost double. Optional years say when the soul entered and left.',
            '**Reborn** (2–12 people, in order): a thread of embers runs from life to life, each marked with a lotus and a Roman numeral.',
            '**Alternate selves** (2–6 people): a crackling rift and a mirror pane stand between the versions.',
            '**Returned from death** (1 person): ghost flames and a broken ring, with the years they came back and were laid to rest again.',
            '**Undying** (1 person): a halo and a slowly turning ouroboros.',
            '**Altered aging** (1 person): a frozen clock face rimed with frost, its hands stopped. See [[anomalies#age|Physical age]].'
          ]
        },
        age: {
          title: 'Physical age',
          body: [
            'A body can keep its own clock. A **time traveller** who left at 30 in 2020 and landed in 1850 is still 30 there; a sleeper frozen in stasis for fifty years wakes no older; the **Undying** stop aging at 25. Everywhere the app shows an age (the profile, the Directory, the Sheet’s Age column, the graph’s age labels, the [[timeline]] and the Census) it shows this **physical age**.',
            'Most of it comes from the anomaly itself: a time traveller’s jumps carry their age across, and the Undying stop at 25. For anything else use the **Altered aging** kind: stretches where the body is frozen, slowed or quickened.'
          ],
          steps: [
            'Open an anomaly that has one person (time traveller, returned from death, undying or altered aging). The editor shows an **Aging** section with their aging graph: calendar year across, physical age up.',
            'Add a stretch and give it years and a speed (Frozen, ×0.5, ×2…). Leave a year empty for “since birth” or “for good”.',
            'Or drag the graph itself: a stretch’s edges move it, its middle up or down sets the speed, the stop line sets the age they stop at, and a jump’s ends move its years.'
          ],
          tips: [
            'The profile shows both clocks (the body’s age and the calendar years since birth) and, for the reborn, the previous and next life with the soul’s total age.',
            'On the timeline, lifelines stay in calendar years but carry a tick every ten physical years: none along a frozen stretch, and a break with the age at each jump. Hover the life to read its age at any year.',
            'The Census switch **Physical** counts ages by each body’s own clock; turn it off for calendar ages.'
          ]
        },
        create: {
          title: 'Giving someone a special status',
          steps: [
            'Right-click a person (or a selection) and choose **Give a special status…**, then a kind. You can also use **New anomaly** in the graph’s Focus pane or in the command palette (`Ctrl+K`).',
            'Pick the people. For kinds where order matters (soul then vessel, the lives of the reborn) use the arrows to reorder them.',
            'Add the dates the kind takes, an optional title, a colour and a note, then **Create**.'
          ],
          tips: [
            'Each kind needs a minimum number of people. If you delete someone and an anomaly is left with too few, it goes too.',
            'Creating and editing anomalies can be undone like any other edit.'
          ]
        },
        graph: {
          title: 'On the graph',
          body: [
            'Hover an effect to lift it and dim the others. Click it to select its people; double-click it to edit. New anomalies ignite with a burst.',
            'The **Anomalies** section of the Focus pane lists every anomaly. Turn the effects on or off, switch **Motion** between Full and Calm, and show or hide role labels. The gather button beside each one glides its people into the kind’s formation (the soul hovering over its vessel, the lives on an arch, the selves mirrored) as one undoable step.',
            'In the **Birth** layout a time traveller’s jumps open as wormholes between the years they leave and land.'
          ],
          tips: ['Gather works in every 2D layout except Spotlight.']
        },
        timeline: {
          title: 'On the timeline',
          body: [
            'The timeline draws anomalies across the years: wormholes for each jump, a passage between soul and vessel over the years of the possession, numerals linking the lives of the reborn, a braid between twin souls, a seam between alternate selves, a ghost stretch for the returned dead and a gilded lifeline for the undying.'
          ]
        }
      }
    },
    'tag-clusters': {
      title: 'Tag clusters',
      summary: 'Gather people into neighbourhoods on the graph by their tags.',
      sections: {
        strip: {
          title: 'The tag strip',
          body: [
            'Turn on the magnet in the graph’s header to open the **tag strip**. Its tabs are your tag **types** (tags without a type sit under **Untyped**); each tab lists that type’s tags as chips in their own colours, with how many people wear them.',
            'Click a chip and its members glide together into a neighbourhood, wrapped in a soft membrane in the tag’s colour with its name on top. Click it again and they drift back. **Cluster all** gives every tag of the type its own neighbourhood at once, sized by how many people it holds.'
          ],
          tips: [
            'Someone in two clustered tags settles where the two neighbourhoods meet.',
            'Family lines still pull, so they stretch between clusters — a quick way to see how houses, factions or powers are tied together.',
            '**Pull** sets how tightly the clusters gather (it is the same setting as [[physics|Cluster pull]] in the Style Studio). The eraser clears every cluster.'
          ]
        },
        layouts: {
          title: 'Clusters in each layout',
          body: [
            'In **Organic** the clusters are a live force: the layout keeps breathing around them. In **Free** people glide to their neighbourhood and stay pinned there. In **Birth** and **Generations** people only move sideways, so the year and generation rows stay true.',
            'Each scene remembers its own clusters for each layout. Clustering only rearranges the view — it never changes your data, it works while visiting someone else’s tree, and clearing it sends everyone back to where they were (except people you moved by hand meanwhile). Spotlight and Space have no clusters.'
          ]
        }
      }
    },
    physics: {
      title: 'Physics',
      summary: 'The forces that arrange the Organic layout, each with a picture of what it does.',
      sections: {
        forces: {
          title: 'The forces',
          body: [
            'Open **Style**, then the graph’s **Physics** chapter. **Centre gravity** keeps a sprawling tree compact, **Link distance** sets how long relationship lines want to be, and **Generation pull** draws people into rows by generation, founders on top.',
            'In Advanced mode you also get **Link strength** (how stretchy the lines are), **Repulsion** (how hard people push each other away), **Collision padding** (the room kept around each person) and **Cluster pull** (how tightly [[tag-clusters|tag clusters]] gather).'
          ],
          tips: [
            'The layout settles again a moment after you let go of a slider, not on every step.',
            'Reset the chapter to go back to the defaults.'
          ]
        },
        help: {
          title: 'What does this slider do?',
          body: [
            'Every physics slider has a round **?** button. It opens a short explanation with a tiny looping picture of the force — dots gathering, springs stretching, rows forming — so you can see what turning it up will do before you try. Press `Esc` or click elsewhere to close it.'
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
    lore: {
      title: 'Lore pages',
      summary:
        'Write a person’s story as a real page — headings, emphasis, quotes and lists — with links to the people, events and eras in it.',
      sections: {
        write: {
          title: 'Write a lore page',
          body: [
            'A lore page is a trait of the kind **Lore page**. Add one from the [[traits|trait]] list in the person form, or open a profile and click **Write a lore page** in its **Lore** section — the first page creates the trait for the whole project.',
            'The editor is a calm writing surface with a live preview beside it (or a Write / Preview switch on narrow screens). It uses simple Markdown: a line starting with `#` is a heading, `-` starts a list, `>` a quote, and the toolbar adds bold, italic, links and dividers for you.'
          ],
          keys: [
            ['Ctrl+B', 'Bold'],
            ['Ctrl+I', 'Italic'],
            ['Ctrl+K', 'Web link'],
            ['Ctrl+S', 'Save the page'],
            ['Esc', 'Close (asks before dropping edits)']
          ],
          tips: [
            'Saving a page is one step you can undo with `Ctrl+Z`. A page holds up to 100 000 characters.'
          ]
        },
        links: {
          title: 'Link people, events and eras',
          body: [
            'Type `[[` anywhere in a page and a list of people, [[chronicle|story events and eras]] opens. Pick one with the arrow keys and `Enter`: the link remembers who it points at, so renaming that person keeps it right.',
            'You can also write a name by hand between double square brackets; it is matched by name when the page is read.'
          ],
          tips: [
            'A link to someone who was deleted reads as struck through; undo the delete and it comes back to life.',
            'Links to web pages must start with http or https — anything else keeps its text but loses the link.'
          ]
        },
        read: {
          title: 'Reading a page',
          body: [
            'In the profile the **Lore** section sets the page in book type, with a large first letter on long pages (an illuminated initial in the Medieval theme, a brush-drawn one in 水墨 Ink).',
            'Links are little chips: hover one to see who or what it is, click it to go there — following a person carries their picture into their own profile. Under the page, **Mentioned in** lists every lore page and chronicle entry that links to this person, with the sentence that mentions them.'
          ]
        }
      }
    },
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
        },
        timeframes: {
          title: 'Traits that change over time',
          body: [
            'Some things change in a life: a job, a home, a title. Turn on **Set timeframe** in a trait’s ⋯ menu (Advanced mode) and the trait keeps a **history** — several periods, each with its own value and years. Open ends are fine (“since 1886”), and a period with no years counts as “always”.',
            'Everywhere time matters, Kith shows the value **as of** the year on the Time slider: names in the graph change (and cross-fade), the profile’s **Through the years** section rolls to the year, and the sheet shows that year’s value with a clock in the column header. With the slider off you see the current value — the open-ended or latest period.'
          ],
          steps: [
            'Open a person’s form. Under the trait, click the **history** chip to open its mini timeline.',
            'Click **Add period**, pick the value and type its years. The period before it is closed where the new one starts.',
            'Drag a period’s edges on the bar to retime it, or select an edge and use the arrow keys.'
          ],
          tips: [
            'Where two periods overlap, the one that starts later wins; the editor marks the overlap. Years with no period read as “—”.',
            'In the sheet, editing a cell while the Time slider is engaged edits the period in force that year ([[sheet|the Sheet]]).',
            'Turning timeframes off keeps each person’s current value and drops the rest — undo brings it back.',
            'On the Timeline, a small diamond on a life marks each change of a trait shown in the graph — hover it for the year and the new value. While the Time slider runs, the graph says “Labels as of …” beside the slider.'
          ]
        },
        reshape: {
          title: 'Change type, default value, name order',
          body: [
            '**Change type…** in a trait’s ⋯ menu converts it — text ↔ choice, text ↔ lore page, number ↔ slider ↔ number range, date ↔ date range, and text → number where the text is a number. Before anything changes you see every value that would change or be lost; the conversion is one step, so Undo puts it all back. A trait in a slot only offers types that slot accepts.',
            '**Default value…** (locked traits) pre-fills every new person. The form marks it “default”; change it or keep it. People who already exist are not touched.',
            'Several name traits (given name, family name…) can be put in order: drag a name card’s grip in the Name slot, or focus the grip and use the arrow keys.'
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
        },
        smart: {
          title: 'Smart tags',
          body: [
            'A **smart tag** has a rule instead of a member list: “Occupation is one of Smith, Miner”, “Birth decade is the 1880s”, “Alive in the year 1914”, “Generation is 3”, “Relationships include Spouse”, “Tags include House Stark”. Join conditions with **all** or **any**. Everyone who matches is a member, and the membership updates by itself as your data changes.',
            'Smart tags work wherever tags do — chips, the Directory’s Groups filter, Groups scenes, tag clusters and special effects. They wear a small wand; hover it to read the rule in words. Because the rule decides, a smart tag can’t be added to or removed from someone by hand.'
          ],
          steps: [
            'Click **Smart tag…** under the tags in a person’s form, or in the Groups view’s **Manage** panel.',
            'Name it, then add conditions. The live strip shows who matches as you type.',
            'Click **Create smart tag**. Click the wand on any of its chips to change the rule later.'
          ],
          tips: [
            'Turn on **Follow the Time slider** and the tag changes with the slider: traits that change over time ([[traits#timeframes|timeframes]]) are read as of its year, and “Alive in” with no year means alive in that year.',
            'If a trait or option a condition uses is deleted, the condition says so and matches nobody until you fix it.',
            '**Make ordinary tag** freezes today’s members into a normal tag you edit by hand.'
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
        surfaces: {
          title: 'Surfaces: paper, stone, clay, wood',
          body: [
            'The **Surface** chapter of the Graph and Timeline layers puts your tree on a material: paper, papyrus, silk, bamboo slips, stone, marble, slate, bronze, clay or wood. Each one comes in a pale and a dark version that follows your theme, and most have their own border — a deckle edge, a key-fret band, a carved frame.',
            '**Texture** sets how strongly the grain shows. **Carving** sets the nodes and lines into the surface, as if they were chiselled or pressed in. **Frame** shows or hides the border. **Theme default** brings back the theme’s own background.'
          ],
          tips: [
            'Try the **Stele**, **Clay Tablet**, **Woodcut** and **Scroll** looks: each picks a surface with matching nodes, lines and colours.',
            'Image exports are printed on the same surface. Performance mode turns carving off to keep panning smooth.'
          ]
        },
        picture: {
          title: 'A picture under the graph',
          body: [
            'Each graph scene can lie on a picture of your own — a map, a coat of arms, an old photograph. Open the **Surface** chapter of the Graph layer and press **Choose an image…**, or simply drop a picture file onto the graph and answer **Use as background**. The picture develops in like a photograph and from then on pans, zooms and tilts with the tree.',
            '**Opacity** and **Blend** decide how it meets the ground: **Normal** shows it as it is, **Multiply** darkens into it like ink on paper, **Soft light** lays a gentle wash, and **Tint** recolours it to sit in the current theme. **Lock in place** stops it from being moved by accident.'
          ],
          steps: [
            'Press **Fit to tree** to cover everyone in the scene with the picture.',
            'Press **Place…** to position it by hand: drag inside the frame to move it, drag a corner to resize (hold `Shift` for a free aspect), and drag the round handle to rotate (hold `Shift` to snap). Edges snap to the tree while you move; hold `Alt` to stop that.',
            'Press **Done** or `Esc` when it sits right.'
          ],
          tips: [
            'Choosing, replacing and removing the picture are one undo step each, and so is every move, resize or turn — `Ctrl+Z` puts it back.',
            'Every scene keeps its own picture. Large pictures are scaled down to 4096 pixels on their longest side, and image exports print the picture under the tree.'
          ]
        },
        sides: {
          title: 'Parent lines by side',
          body: [
            'In the **Whole app** layer, the **Palette** chapter can colour every parent-to-child line by the parent’s side: a father’s lines in one colour, a mother’s in another. By default the two colours follow the gender colours of the palette; pick your own to override them.',
            '**Fade toward the child** lets each line drift from the parent’s colour toward the ordinary line colour as it reaches the child, so you can read a family’s two sides at a glance. Adoptive lines take a softer version of the same colour.'
          ],
          tips: [
            'The **Lineage** focus and the graph legend use the same two colours. The Dynamics lens, time travel and the ink brush all keep working on top of them.'
          ]
        },
        breath: {
          title: 'Breathing highlights',
          body: [
            'A person marked as highlighted wears a ring on the graph. With **Highlighted people breathe** (Graph layer, **Nodes** chapter) that ring swells and settles slowly, every few seconds, so the people you care about stand out without shouting.',
            'The breathing pauses under reduced motion, in Performance mode and in image exports, and costs nothing when nobody is highlighted.'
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
