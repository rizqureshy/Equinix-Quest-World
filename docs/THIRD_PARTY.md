# Third-party software

Written by `npm run licences` from what is installed. Do not edit by hand.

## Shipped to the learner's browser

| Package | Version | Licence | Home |
| --- | --- | --- | --- |
| three | 0.187.0 | MIT | https://threejs.org/ |

Nothing else from outside the project is in the built page: no fonts, no analytics, no
embedded services. The page's own text, the film and the PDFs are original to the project.
Quinn's voice (not in the enterprise build) is a generated asset, recorded in
[public/assets/manifest.json](../public/assets/manifest.json).

## Used only to build and test

| Package | Version | Licence | Home |
| --- | --- | --- | --- |
| @types/three | 0.187.0 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/three |
| axe-core | 4.14.1 | MPL-2.0 | https://www.deque.com/axe/ |
| typescript | 7.0.2 | Apache-2.0 | https://www.typescriptlang.org/ |
| vite | 8.4.1 | MIT | https://vite.dev |
| vitest | 5.1.2 | MIT | https://vitest.dev |

These and what they depend on (92 packages installed in all) never reach a
learner. Their exact versions are fixed in `package-lock.json`. The smoke test, the film and
the PDFs also use Playwright with Chromium and, for the film, ffmpeg; neither is a dependency
of the project and neither is shipped.
