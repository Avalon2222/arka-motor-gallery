import { Shell, metadataFor } from "../shared";

export { viewport } from "../shared";
export const metadata = metadataFor("en");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Shell lang="en">{children}</Shell>;
}
