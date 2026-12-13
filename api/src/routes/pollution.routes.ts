import { Application, Router } from "express";
import pollutionController from "../controllers/pollution.controllers";
import { checkJwt } from "./jwtMiddleware";

export default (app: Application): void => {
  const router = Router();

  router.get("/", pollutionController.getAll);
  router.get("/:id", pollutionController.getById);
  router.post("/", pollutionController.create);
  router.put("/:id", pollutionController.update);
  router.delete("/:id", pollutionController.remove);

  // Served under /api/pollutions (used by the front) and /api/pollution (singular).
  // checkJwt protects every route of the router at once: no token, no access.
  app.use("/api/pollutions", checkJwt, router);
  app.use("/api/pollution", checkJwt, router);
};
