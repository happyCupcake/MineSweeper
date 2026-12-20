# Original Java version

The text-based Minesweeper this project started as (AP Computer Science).

```bash
cd java
javac MrinaliMinesweeper.java && java MrinaliMinesweeper 9 9 10   # generate and print a board
javac MyGame.java && java MyGame                                   # play in the console
```

The web edition (`../src/engine/`) ports its mine counting (`addMineCount`/`countMines`) and
flood fill (`Expandfunc.calc`, made iterative), and uses its 9×9 test board as a golden test.
