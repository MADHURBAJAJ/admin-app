export async function GET() {
  return Response.json({
    status: "ok",
    message: "Admin API connected successfully!",
  });
}
