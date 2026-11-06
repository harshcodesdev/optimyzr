# Security

Optimyzr is early-access software intended for a private, trusted backend environment. The engine secret grants broad access; it is not a multi-tenant authorization system. See [deployment guidance](docs/setup.md#production-deployment).

Do not include credentials, refresh tokens, customer identifiers, or private campaign data in public issues. For a sensitive report, use GitHub's private vulnerability reporting feature if it is enabled for this repository. If no private channel is available, ask the maintainer for one without publishing exploit details or secrets. No response-time or support guarantee is established.

The original repository tracked credential files. Removing them from the current tree does not revoke credentials or erase every historical copy. Before publication, the owner must rotate affected credentials and review repository history and any existing remotes or clones. Do not publish local history backups.
