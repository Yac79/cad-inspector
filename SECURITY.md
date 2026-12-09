# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.9.0 | Yes |
| 0.8.1 | Yes |
| Earlier versions | No |

## Reporting a vulnerability

Please do not report security vulnerabilities in public issues, discussions or
pull requests.

Use GitHub's private vulnerability reporting:

1. Open the **Security** tab of this repository.
2. Click **Report a vulnerability**.
3. Fill in the private advisory form.

The report is visible only to the repository maintainers and to you as the
reporter. It is not public.

Include, when possible:

- affected version (shown in the About panel);
- browser and operating system;
- steps to reproduce;
- impact and attack scenario;
- a proof of concept or minimal sample.

Do not send confidential CAD models or proprietary geometry. Use a minimal
synthetic sample that reproduces the issue.

## What to expect

- Acknowledgement on a best-effort basis, typically within 7 days.
- No bug bounty is offered.
- Coordinated disclosure is preferred: please allow reasonable time for a fix
  before publishing details.

## Scope

This policy covers the CAD Inspector single-file HTML application, the source
code in this repository and the build scripts.

Third-party components (Open CASCADE Technology, occt-wasm, RapidJSON) are
governed by their own projects and licenses; report their issues upstream as
well when appropriate.
