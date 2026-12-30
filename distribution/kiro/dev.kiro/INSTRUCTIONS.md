# Meshy

Makes 3D models from text or pictures through Meshy's hosted MCP server, then textures, rigs and animates them and saves the files into the project. There is nothing else to install.

Before any generation, read this power's `meshy-generate-3d` skill and follow it. It says which models to choose, how to quote the credits, and when to wait for the user.

- **Credits:** every generation spends the user's Meshy credits. Quote the price from `get_balance` and get a yes before the first paid call. A request that already states the models to make and a credit budget counts as that yes, up to the budget.
- **Sign-in:** the user signs in to Meshy in a browser. If the server isn't connected or its tools are missing, ask the user to sign in from Kiro's list of MCP servers, where this one is `power-meshy-meshy` (`/mcp` in the Kiro CLI, which copies a link to paste into a browser within about a minute), and end your turn. Don't ask for an API key or a password, and don't use another Meshy server, skill or command line tool instead.
- **Free questions:** `get_balance`, `list_tasks` and `get_task` spend nothing, so use them straight away when the user asks about credits, their plan or past models.
