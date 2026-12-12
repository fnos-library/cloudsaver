// filepath: /D:/code/CloudDiskDown/backend/src/middleware/auth.ts
import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import User from "../models/User";
import { config } from "../config";

interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    role: number;
  };
}

export const authMiddleware = async (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void | Response> => {
  // 家庭内网免登录模式：默认以本地管理员身份放行所有接口
  req.user = {
    userId: "1",
    role: 1,
  };

  let token = req.headers.authorization?.split(" ")[1];
  if (!token && req.path === "/baidu/tasks/stream" && typeof req.query.token === "string") {
    token = req.query.token.trim();
  }
  if (token) {
    try {
      const decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;
      const user = await User.findOne({ where: { userId: decoded.userId } });
      if (user) {
        req.user = {
          userId: decoded.userId,
          role: user.role,
        };
      }
    } catch {
      // 忽略过期/无效 token，保持内网免登录放行
    }
  }

  return next();
};
