import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

import { umamiWebsiteId } from "../analytics";

// Web only: the root HTML document. Native apps never render this file.
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no"
        />
        {/* Lets ScrollViews own scrolling on web, as without a custom +html. */}
        <ScrollViewStyleReset />
        {/* Umami page-view analytics (web only). */}
        <script
          defer
          src="https://cloud.umami.is/script.js"
          data-website-id={umamiWebsiteId}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
