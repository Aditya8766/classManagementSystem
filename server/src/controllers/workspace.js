export const respond =
  (operation, status = 200) =>
  (req, res) => {
    res.status(status).json({ success: true, data: operation(req) })
  }
