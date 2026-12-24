import { Shell, metadataFor } from "../shared";

export { viewport } from "../shared";
export const metadata = metadataFor("id");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Shell lang="id">{children}</Shell>;
}
