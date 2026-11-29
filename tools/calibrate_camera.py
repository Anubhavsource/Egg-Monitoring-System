"""Calculate px/mm from a calibration photo with one measured object edge."""
import argparse
from pathlib import Path
import cv2
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("image",type=Path)
parser.add_argument("--known-mm",type=float,required=True,help="Known width of the visible calibration object")
args=parser.parse_args()
if args.known_mm<=0:raise SystemExit("--known-mm must be greater than zero")
im=cv2.imread(str(args.image))
if im is None:raise SystemExit("Could not read image")
gray=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY);edges=cv2.Canny(gray,40,120);contours,_=cv2.findContours(edges,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
if not contours:raise SystemExit("No object contour found; improve contrast and try again")
_,(w,h),_=cv2.minAreaRect(max(contours,key=cv2.contourArea));pixels=max(w,h)
if pixels<=0:raise SystemExit("Could not measure object edge")
print(f"PIXELS_PER_MM={pixels/args.known_mm:.4f}")
