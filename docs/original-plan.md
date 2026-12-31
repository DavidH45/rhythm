I'd build this as a **Progressive Web App (PWA)**. You'd have a normal website that you can add to your iPhone's home screen and use like a standalone app, without needing to publish anything to the App Store.

I'd design the entire experience around one principle — **logging something should take less than two seconds.**

# 1. App concept

**Potential names**

- Rhythm
- Daily
- Ritual
- Pulse
- Tally
- Loop

Personally, I'd go with **Rhythm**.

A private, personal activity tracker that helps you understand your habits, routines, frequency, and behavioral patterns over time.

You should be able to track activities without necessarily setting goals for them.

# 2. Main dashboard

This is where you would spend 95% of your time.

When you open the app, you immediately see your most common activities and when you last performed them.

### Wednesday, December 30

*6 activities logged today*

| Activity | Last logged | Quick log |
|---|---|---|
| 🪥 Brush Teeth | 3 hours ago | ＋ |
| 🚿 Shower | Yesterday | ＋ |
| 🧴 Skincare | 2 days ago | ＋ |
| 💪 Workout | 3 days ago | ＋ |
| 🛏️ Change Sheets | 8 days ago | ＋ |
| 🧺 Laundry | 5 days ago | ＋ |
| 💧 Drink Water | 45 minutes ago | ＋ |

### Private activities 🔒

| Activity | Last logged | Quick log |
|---|---|---|
| 🍆 Masturbation | 2 days ago | ＋ |
| ❤️ Sexual Activity | 5 days ago | ＋ |
| 💋 Intimacy | Yesterday | ＋ |

### Interaction design

- **Single tap on ＋** — Instantly logs the activity with the current timestamp.
- **Tap the activity name** — Opens its history and statistics.
- **Long press** — Opens additional logging options.
- **Drag and drop** — Reorders activities.
- **Swipe** — Accesses editing options.

After logging, you get a small vibration and a temporary confirmation.

> ✓ Shower logged at 8:32 AM · Undo

No confirmation dialogs, mandatory notes, or unnecessary screens.

# 3. Activity types

I would support four different tracking types so you can track practically anything.

| Type | Example | How it works |
|---|---|---|
| Event | Shower | Records each occurrence |
| Counter | Drink water | Records an amount |
| Duration | Workout | Records time spent |
| Rating | Mood | Records a score from 1–10 |

Each activity can optionally have a goal or reminder.

For example,

| Activity | Optional goal |
|---|---|
| Brush teeth | Twice daily |
| Shower | Once daily |
| Workout | Four times weekly |
| Change sheets | Every 14 days |
| Masturbation | Tracking only |
| Sexual activity | Tracking only |
| Haircut | Every 30 days |

Tracking-only activities would have no success or failure indicators.

# 4. Categories and activity ideas

Everything would be customizable, including emojis, colors, names, and categories.

### 🧼 Personal hygiene

- Brush teeth
- Floss
- Shower
- Wash hair
- Shave
- Skincare
- Trim nails
- Haircut
- Clean ears

### ❤️ Intimacy & sexual health

- Masturbation
- Sexual intercourse
- Oral sex
- Other sexual activity
- Porn consumption
- Intimacy with partner

You could optionally add private details to individual entries, such as mood, protection used, or notes.

### 🏠 Household

- Laundry
- Change bedsheets
- Vacuum
- Clean bathroom
- Take out trash
- Wash dishes
- Wash towels
- Grocery shopping
- Clean car

### 💪 Health & fitness

- Workout
- Walk
- Drink water
- Take vitamins
- Take medication
- Weigh yourself
- Eat fast food
- Drink soda
- Caffeine consumption
- Sleep

### 🧠 Mental & spiritual

- Pray
- Read Bible
- Attend church
- Journal
- Read a book
- Screen-free time
- Mood check-in

### 🎮 Lifestyle

- Gaming
- Personal coding projects
- Date night
- Call family
- Spend time outside
- Eat out
- Make a purchase

# 5. Navigation

Keep the bottom navigation extremely simple.

| Tab | Purpose |
|---|---|
| 🏠 Home | Quick logging |
| 📅 History | Previous activities and calendar |
| 📊 Insights | Statistics and trends |
| ⚙️ Settings | Customization and privacy |

There would also be a floating **＋** button for adding activities that aren't currently on your dashboard.

# 6. History

A chronological timeline of everything you've logged.

### Today

| Time | Activity |
|---|---|
| 8:32 AM | 🚿 Shower |
| 8:41 AM | 🪥 Brush Teeth |
| 9:15 AM | ☕ Coffee |
| 12:30 PM | 🍔 Fast Food |
| 5:40 PM | 💪 Workout |
| 10:15 PM | 🪥 Brush Teeth |

You would be able to:

- Edit timestamps.
- Delete accidental entries.
- Add forgotten activities retroactively.
- Filter by category or activity.
- Search history.
- Switch between timeline and calendar views.

# 7. Insights and analytics

This is where I think the app could get really interesting once you've used it for a few months.

## Individual activity statistics

For example, opening the Shower activity could show the following sample data.

| Statistic | Value |
|---|---:|
| Last occurrence | 14 hours ago |
| Today | 1 |
| This week | 6 |
| This month | 26 |
| All time | 183 |
| Average frequency | Every 1.15 days |
| Longest gap | 3 days |
| Most common time | 8–9 AM |
| Most common day | Sunday |

### Visualizations

- GitHub-style activity heatmap.
- Daily, weekly, and monthly bar charts.
- Time-of-day distribution.
- Day-of-week distribution.
- Frequency trends.
- Monthly comparisons.
- Average time between occurrences.
- Goal completion percentage.

## Automatic observations

The app could generate observations based on your own data without needing AI.

For example,

- You've brushed your teeth twice a day on 83% of days this month.
- You're working out 24% more frequently than last month.
- You typically change your bedsheets every 17 days.
- Most of your late-night activity happens on weekends.
- It's been 32 days since your last haircut.
- You tend to eat fast food more frequently on Fridays.

## Activity correlations

Eventually, you could compare two different activities.

- Masturbation frequency vs. sexual activity.
- Exercise vs. mood.
- Sleep vs. caffeine consumption.
- Fast food vs. weight.
- Gaming vs. sleep.
- Prayer vs. mood.

These would show patterns in your recorded data without assuming one activity causes another.

# 8. Smart reminders

I'd support several reminder types.

| Reminder type | Example |
|---|---|
| Scheduled | Brush teeth at 10 PM |
| Time since last occurrence | Change sheets after 14 days |
| Missing activity | Haven't brushed teeth by 11 AM |
| Weekly target | Only worked out twice this week |
| Recurring | Take vitamins every morning |

The **time since last occurrence** reminder would be particularly useful.

If you change your sheets early, the next reminder automatically adjusts based on when you actually changed them.

Private notifications would have generic wording.

> You have a routine reminder.

# 9. Privacy and security

Considering the sensitive information you want to track, I would make privacy a core part of the architecture.

- Single-user account.
- No public registration.
- Face ID-compatible passkey authentication.
- Optional automatic locking after inactivity.
- Individually hidden categories.
- Separate unlock for private activities.
- Generic notification content.
- Encrypted backups.
- No third-party analytics or advertising.
- Complete data export and deletion.
- Option to exclude private activities from general statistics.

I'd also add a **Discreet Mode** that hides sensitive activities, their history, and their statistics until you unlock them.

# 10. iPhone integration

Since you have an iPhone and were recently looking into NFC tags, I think you'd really enjoy this part.

You could integrate the app with Apple Shortcuts and NFC tags through authenticated logging endpoints.

| NFC tag location | Action |
|---|---|
| Bathroom mirror | Log brushing teeth |
| Shower door | Log shower |
| Washing machine | Log laundry |
| Bedside table | Log going to bed |
| Water bottle | Log drinking water |
| Bible | Log Bible reading |
| Gym bag | Log workout |

You could also create shortcuts for your iPhone Action Button, Home Screen, and Control Center where supported.

Imagine finishing brushing your teeth, tapping your phone against the NFC tag on your mirror, and having it automatically logged without opening the app.

# 11. Recommended tech stack

Given your experience with Next.js and your homelab, this is what I'd use.

| Component | Technology |
|---|---|
| Frontend | Next.js + TypeScript |
| Styling | Tailwind CSS |
| Components | shadcn/ui |
| Icons | Lucide React |
| Animations | Motion |
| Charts | Recharts |
| Backend | Next.js Route Handlers |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | Better Auth + Passkeys |
| PWA | Serwist |
| Offline storage | IndexedDB + Dexie.js |
| Notifications | Web Push |
| Deployment | Docker Compose |
| Hosting | Your homelab |
| Remote access | Tailscale or HTTPS reverse proxy |

**Estimated additional hosting cost — $0/month** if you use your existing homelab and network infrastructure.

Since you're the only user, I wouldn't bother with a separate NestJS backend, Redis, microservices, or complicated infrastructure.

## Architecture

```mermaid
flowchart TD
    A["iPhone PWA"] --> B["Local IndexedDB"]
    A --> C["Next.js API"]
    D["Apple Shortcuts & NFC"] --> C
    B -->|Sync when online| C
    C --> E["PostgreSQL"]
    F["Reminder worker"] --> E
    F --> G["Push notifications"]
    G --> A
    E --> H["Encrypted backups"]
```

I'd make it **offline-first**, so even if your homelab is down or you don't have service, you can still log activities. Everything syncs when connectivity returns.

# 12. Database design

You really only need a handful of core tables, alongside authentication and notification records.

### Categories

| Field | Type |
|---|---|
| id | UUID |
| name | String |
| icon | String |
| color | String |
| isPrivate | Boolean |
| sortOrder | Integer |

### Activities

| Field | Type |
|---|---|
| id | UUID |
| categoryId | UUID |
| name | String |
| icon | String |
| color | String |
| trackingType | Enum |
| unit | String? |
| defaultValue | Decimal? |
| isPrivate | Boolean |
| isFavorite | Boolean |
| isArchived | Boolean |
| sortOrder | Integer |
| createdAt | DateTime |

### ActivityLogs

| Field | Type |
|---|---|
| id | UUID |
| activityId | UUID |
| occurredAt | DateTime |
| value | Decimal? |
| durationSeconds | Integer? |
| notes | String? |
| metadata | JSON? |
| source | Enum |
| createdAt | DateTime |
| updatedAt | DateTime |
| deletedAt | DateTime? |

### Goals

| Field | Type |
|---|---|
| id | UUID |
| activityId | UUID |
| target | Decimal |
| period | Daily / Weekly / Monthly / Interval |
| intervalDays | Integer? |
| enabled | Boolean |

### Reminders

| Field | Type |
|---|---|
| id | UUID |
| activityId | UUID |
| type | Enum |
| schedule | JSON |
| enabled | Boolean |
| lastSentAt | DateTime? |

Every occurrence should be stored as its own record. That gives you the flexibility to calculate virtually any statistic later without losing historical information.

# 13. UI design direction

I'd go for a premium, minimal, native iOS-inspired interface.

- Dark mode by default.
- Near-black background.
- Slightly lighter activity cards.
- Rounded corners.
- Large, easily tappable buttons.
- Colored activity icons.
- Subtle animations.
- Minimal text.
- No unnecessary graphs on the home screen.
- No hamburger menus.
- No mandatory daily checklists.

### Color palette

| Element | Color |
|---|---|
| Background | `#0B0B0F` |
| Cards | `#17171D` |
| Elevated cards | `#22222B` |
| Primary accent | `#8B5CF6` |
| Success | `#34D399` |
| Reminder | `#FBBF24` |
| Primary text | `#FAFAFA` |
| Secondary text | `#9898A6` |

I'd offer two dashboard layouts.

- **Compact list** — More activities visible at once.
- **Two-column grid** — Larger buttons for faster logging.

# 14. Development roadmap

| Phase | Features | Estimated effort |
|---|---|---:|
| 1 — Foundation | Database, authentication, PWA, layout | 4–6 hours |
| 2 — Core tracking | Activities, categories, quick logging, undo | 6–10 hours |
| 3 — History | Timeline, calendar, editing, filtering | 4–8 hours |
| 4 — Analytics | Charts, heatmaps, statistics | 6–10 hours |
| 5 — Privacy | Private categories, locking, backups | 5–8 hours |
| 6 — Reminders | Push notifications, scheduling | 4–8 hours |
| 7 — Integrations | Shortcuts, NFC, offline synchronization | 8–14 hours |
| 8 — Polish | Animations, testing, deployment | 4–8 hours |

**Estimated total — 41–72 development hours**, depending on how polished you want it.

# 15. Features I would consider adding later

- Annual Spotify Wrapped-style personal recap.
- Custom activity fields.
- Vacation and sick-day mode.
- CSV and JSON exports.
- Monthly personal reports.
- Activity bundles that log multiple things at once.
- Frequently logged activity suggestions based on time of day.
- Natural-language logging, such as “Showered and brushed my teeth 20 minutes ago.”
- Optional Apple Watch companion app.
- Optional self-hosted AI for analyzing behavioral patterns.

---

**My biggest recommendation is to build the quick logging experience first.**

I'd actually use the app for two weeks before building most of the advanced features. You'll quickly discover what you actually want to track and what makes you avoid opening it.

The ideal experience is opening Rhythm, tapping three activities, and closing it again in under five seconds. Everything else should happen automatically in the background.