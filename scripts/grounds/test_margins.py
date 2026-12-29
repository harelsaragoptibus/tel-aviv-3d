"""Focused offline ground data tests, no raw survey files required."""
import unittest
import numpy as np
from margins import close_strips, weights


def deviations(degrees):
    # A binary half-metre image with a true analytic edge. Track the
    # zero crossing of the interpolated signed supports in metres.
    x, y = np.meshgrid(np.arange(140), np.arange(140))
    cells = np.stack((x-70.,y-70.),axis=-1)
    a = np.deg2rad(degrees)
    normal = np.array([np.sin(a),np.cos(a)])
    tangent = np.array([normal[1],-normal[0]])
    signed = cells@normal-.212
    labels = np.where(signed>0,4,6).astype(np.uint8)
    tex = weights(labels)
    np.testing.assert_array_equal((tex+10)//20,labels)
    q = (tex.astype(float)-labels*20+8)*np.sign(signed)
    along = np.linspace(-42,42,1301)
    origin = tangent*along[:,None]+normal*.212+70.
    lo,hi = -np.ones(len(along)),np.ones(len(along))
    for _ in range(15):
        test = (lo+hi)*.5
        at = origin+normal*test[:,None]
        corner = np.floor(at).astype(int)
        u,v = (at-corner).T
        x,y = corner.T
        z = ((1-u)*(1-v)*q[y,x]+u*(1-v)*q[y,x+1]+
             (1-u)*v*q[y+1,x]+u*v*q[y+1,x+1])
        lo = np.where(z<0,test,lo)
        hi = np.where(z>0,test,hi)
    return np.abs(test)*.5


class GroundMargins(unittest.TestCase):
    def test_straight_cuts(self):
        rows = np.array([deviations(a) for a in np.linspace(2,88,41)])
        self.assertLess(np.median(rows),.026)
        self.assertLess(np.quantile(rows,.95),.09)
        self.assertLess(rows.max(),.19)

    def test_materials_stay_distinct(self):
        rng = np.random.default_rng(123)
        data = rng.integers(0,12,(128,128),dtype=np.uint8)
        coded = weights(data)
        untouched = np.isin(data,[0,1,10])
        np.testing.assert_array_equal(coded[untouched],20*data[untouched])
        np.testing.assert_array_equal((coded+10)//20,data)

    def test_only_matching_walks_along_mapped_paths_join(self):
        p=np.full((30,40),4,np.uint8)
        p[:,8:12]=6
        p[:,20:32]=6
        near=np.ones_like(p)
        near[:12,:]=0
        q=close_strips(p,near)
        self.assertTrue(np.all(q[12:24,8:12]==4))
        np.testing.assert_array_equal(p[:12],q[:12])
        np.testing.assert_array_equal(p[:,20:],q[:,20:])
        p[:,:8]=5
        np.testing.assert_array_equal(close_strips(p,near),p)
        for kind in (0,1,7,10,11):
            p[:,:8]=4
            p[:,8:12]=kind
            np.testing.assert_array_equal(close_strips(p,near),p)


if __name__=='__main__':
    unittest.main()
