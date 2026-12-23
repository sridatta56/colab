import { apiRoutes } from "@/lib/api/routes";
import { dispatch } from "@/lib/api/router";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(req: Request, { params }: Ctx) {
  const { path } = await params;
  return dispatch(apiRoutes, req, "/" + path.join("/"));
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
