
export const hasRole = (allowedRoles: string[]) => (req: any, res: any, next: any) => {
    if (!req.user?.role || !allowedRoles.includes(req.user.role)) {
        return res.status(403).json({
            success: false,
            error: 'Forbidden, insufficeint permissions'
        });
    }
    next();
};