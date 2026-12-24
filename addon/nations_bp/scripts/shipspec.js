// Written by tools/ships.py: do not edit. Seats, guns (left, up, ahead, in blocks), tanks.
export const FLAGS = ["germany", "russia", "mongolia", "turkey", "china", "egypt", "iraq", "japan"];
/** @type {Record<string, {id: string, name: string, seats: number, guns: number[][], box: number[], health: number, tank: number, burn: number, pace: number}>} */
export const SHIPS = {
  "small": {
    "id": "nations:ship_small",
    "name": "سفينة الصقر",
    "seats": 3,
    "guns": [
      [
        0.0,
        1.79,
        2.77
      ]
    ],
    "box": [
      3.0,
      3.4
    ],
    "health": 300,
    "tank": 3000,
    "burn": 1.0,
    "pace": 10
  },
  "medium": {
    "id": "nations:ship_medium",
    "name": "سفينة العاصفة",
    "seats": 5,
    "guns": [
      [
        -0.86,
        2.02,
        3.06
      ],
      [
        0.86,
        2.02,
        3.06
      ]
    ],
    "box": [
      4.0,
      4.0
    ],
    "health": 500,
    "tank": 4500,
    "burn": 1.5,
    "pace": 8
  },
  "large": {
    "id": "nations:ship_large",
    "name": "سفينة التنين",
    "seats": 10,
    "guns": [
      [
        -2.87,
        2.52,
        1.12
      ],
      [
        2.87,
        2.52,
        1.12
      ],
      [
        -2.87,
        2.52,
        -1.88
      ],
      [
        2.87,
        2.52,
        -1.88
      ]
    ],
    "box": [
      5.0,
      4.6
    ],
    "health": 800,
    "tank": 7500,
    "burn": 2.5,
    "pace": 7
  }
};
