set -e
OPENBLAS_NUM_THREADS=1 python3 film.py
ffmpeg -v error -y -i ../Stargrim-Mastiff-R2.mp4 -i soundtrack.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -movflags +faststart -t 10.08 local-film.mp4
ffmpeg -i local-film.mp4 -vn -af ebur128=peak=true -f null - 2>&1 | tail -12
