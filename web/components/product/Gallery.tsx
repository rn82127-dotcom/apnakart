"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { ShareIcon } from "../icons";
import { WishlistHeart } from "../WishlistHeart";

export function Gallery({ id, images, title, off }: { id: string; images: string[]; title: string; off: number }) {
  const [i, setI] = useState(0);
  return (
    <div className="pd-card">
      <div className="pd-stage">
        <img src={images[i]} alt={title} />
        {off > 0 && <span className="pd-off">{off}% OFF</span>}
        <div className="pd-tools">
          <WishlistHeart id={id} className="pd-ib" />
          <button
            className="pd-ib"
            aria-label="Share"
            onClick={() => document.getElementById("share")?.scrollIntoView({ behavior: "smooth", block: "center" })}
          >
            <ShareIcon />
          </button>
        </div>
      </div>
      {images.length > 1 && (
        <div className="pd-thumbs">
          {images.slice(0, 4).map((src, k) => (
            <button key={k} className={k === i ? "pd-on" : ""} aria-label={`View ${k + 1}`} onClick={() => setI(k)}>
              <img src={src} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
