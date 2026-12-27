import { Fragment } from "react";
import { DJ_B2B_SEPARATOR, djProfilePath, djsOn, type DjCredits } from "@/app/opium-den/djApi";
import { go } from "~/lib/go";
import { Text, type Props as TextProps } from "~/ui/Text";

/** who played, each name opening their page. */
export function DjNames({ credits, ...text }: { credits: DjCredits } & Omit<TextProps, "children">) {
  const djs = djsOn(credits);
  if (djs.length === 0) return null;
  return (
    <Text {...text}>
      {djs.map((dj, i) => (
        <Fragment key={dj.id}>
          {i > 0 && DJ_B2B_SEPARATOR}
          <Text {...text} accessibilityRole="link" onPress={() => go(djProfilePath(dj.handle))}>
            {dj.name}
          </Text>
        </Fragment>
      ))}
    </Text>
  );
}
