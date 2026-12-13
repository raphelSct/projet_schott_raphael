import { Application, Router } from "express";
import userController from "../controllers/user.controllers";
import { checkJwt } from "./jwtMiddleware";

export default (app: Application): void => {
  const router = Router();

  // Public: signup and login, which give the token
  router.post("/", userController.create);
  router.post("/login", userController.login);
  // Protected: they need a token
  router.get("/", checkJwt, userController.getAll);
  router.delete("/:id", checkJwt, userController.remove);

  app.use("/api/users", router);
};
