# cyberpink nihon next
a widget-based themeable browser homepage / dashboard.

themes override colors, side images (if applicable), and can override other stylesheet properties if desired.

widgets are premade and shipped, and cannot be changed right now (because i don't feel like figuring all that out), but a simplified view can be toggled with a button at the bottom, or by using the - key.

---

### widgets

#### weather card
- contains greeting, date, local time and current weather (uses open-mateo api)
- mousing over a location pops up a card with in-depth weather details (including feels like temp. and 12 hour forecast) and local currency exchange (if defined)

#### nba tracker
- tracks defined nba teams using the espn api
- lists upcoming games, recent wins/losses, up-to-date score
- shows a live icon when games are in-progress
- (coming soon) mousing over a game pops up a card with in-depth score tracking from https://tobographic.xyz/utils/nba

#### github activity
- lists recent commits from a defined git user

#### node status
- tracks resource usage of virtual enviroment nodes using proxmox ve rest api
- currently displays cpu usage, memory utilization, and free disk space
- might be compatible with other rest apis that follow a similar format?

---

### themes

defaults to basic html light theme, dark theme also included (toggled manually; this is intentional as some themes include light and dark variants but might want to be used on other-mode systems, etc.)

several themes are pre-made and shipped, and more will exist in their own repositories

<table>
    <tr>
        <td width="50%">
            <br/><img title="cyberpink" width="250px" src="theme-preview/theme-cyberpink.jpg"/><br/>
            cyberpink</td>
            <td><br/><img title="robyn" width="250px" src="theme-preview/theme-robyn.jpg"/><br/>
            robyn</td>
    </tr>
    <tr>
        <td width="50%">
            <br/><img title="fate-light" width="250px" src="theme-preview/theme-fate-light.jpg"/><br/>
            fate (light)</td>
            <td><br/><img title="fate-dark" width="250px" src="theme-preview/theme-fate-dark.jpg"/><br/>
            fate (dark)</td>
    </tr>
    <tr>
        <td width="50%">
            <br/><img title="wake-light" width="250px" src="theme-preview/theme-wake-light.jpg"/><br/>
            wake (light)</td>
            <td><br/><img title="wake-dark" width="250px" src="theme-preview/theme-wake-dark.jpg"/><br/>
            wake (dark)</td>
    </tr>
    <tr>
        <td width="50%">
            <br/><img title="fluent-light" width="250px" src="theme-preview/theme-fluent-light.jpg"/><br/>
            fluent (light)</td>
            <td><br/><img title="fluent-dark" width="250px" src="theme-preview/theme-fluent-dark.jpg"/><br/>
            fluent (dark)</td>
    </tr>
    <tr>
        <td width="50%">
            <br/><img title="aero" width="250px" src="theme-preview/theme-aero.jpg"/><br/>
            aero</td>
            <td><br/><img title="bis" width="250px" src="theme-preview/theme-bis.jpg"/><br/>
            bis</td>
    </tr>
</table>