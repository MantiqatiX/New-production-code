import unittest

from app.main import health_live


class HealthEndpointTests(unittest.IsolatedAsyncioTestCase):
    async def test_liveness_returns_ok(self):
        self.assertEqual(await health_live(), {"status": "ok"})


if __name__ == "__main__":
    unittest.main()
